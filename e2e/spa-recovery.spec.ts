import { expect, submitLogin, test, type Account } from './spa-fixtures'
import type { Page } from '@playwright/test'

test.use({ trace: 'off', screenshot: 'off' })

async function openReset(page: Page, fragment: string) {
    try {
        await page.goto('/reset-password#' + fragment)
    } catch {
        throw new Error('The fixture could not open the password reset page.')
    }
    await expect(
        page.getByRole('heading', { name: 'Reset your password' }),
    ).toBeVisible()
    await expect.poll(() => new URL(page.url()).hash === '').toBe(true)
}

async function enterPasswords(
    page: Page,
    password: string,
    confirmation: string,
) {
    await page.getByLabel('New password', { exact: true }).fill(password)
    await page.getByLabel('Confirm new password').fill(confirmation)
    await page.getByRole('button', { name: 'Set new password' }).click()
}

function fragmentWithInvalidToken(account: Account): string {
    return new URLSearchParams({
        token: 'unissued-test-token',
        email: account.email,
    }).toString()
}

test('submits generic recovery and resets a real account using the broker fragment', async ({
    page,
    createAccount,
}) => {
    const account = createAccount()
    await page.goto('/forgot-password')
    await page.getByLabel('Email address').fill('invalid-address')
    const invalidEmail = page.waitForResponse((response) =>
        response.url().endsWith('/api/v1/auth/forgot-password'),
    )
    await page.getByRole('button', { name: 'Send reset link' }).click()
    expect((await invalidEmail).status()).toBe(422)
    await expect(page.getByText('Enter a valid email address.')).toBeVisible()

    await page.getByLabel('Email address').fill(account.email)
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByRole('status')).toHaveText(
        /If an account matches that address/,
    )

    const changed = account.password + 'New'
    await openReset(page, fragmentWithInvalidToken(account))
    await enterPasswords(page, changed, changed)
    await expect(page.getByRole('alert')).toContainText(
        'invalid or has expired',
    )

    const fragment = account.resetFragment()
    const token = new URLSearchParams(fragment).get('token') ?? ''
    expect(token.length).toBeGreaterThan(16)
    let leaked = false
    page.on('request', (request) => {
        const url = new URL(request.url())
        leaked ||= (url.pathname + url.search).includes(token)
    })
    page.on('console', (message) => {
        leaked ||= message.text().includes(token)
    })

    await openReset(page, fragment)
    await enterPasswords(page, changed, account.password)
    await expect(
        page.getByText('Enter the same password in both fields.'),
    ).toBeVisible()
    await enterPasswords(page, changed, changed)
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByRole('status')).toContainText(
        'Your password has changed',
    )
    expect(leaked).toBe(false)

    await submitLogin(page, account, account.password)
    await expect(page.getByRole('alert')).toContainText(
        'Check your email address and password',
    )
    await submitLogin(page, account, changed)
    await expect(page.getByText(`Signed in as ${account.name}`)).toBeVisible()
})

test('uses the anonymous preference and persists the active account locale through the API', async ({
    page,
    createAccount,
}) => {
    const account = createAccount()
    await page.goto('/login')
    await page.getByLabel('Language').selectOption('es')
    await expect(
        page.getByRole('heading', { name: 'Iniciar sesión' }),
    ).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await page.reload()
    await expect(
        page.getByRole('heading', { name: 'Iniciar sesión' }),
    ).toBeVisible()

    await page.getByLabel('Correo electrónico').fill(account.email)
    await page.getByLabel('Contraseña', { exact: true }).fill(account.password)
    await page.getByRole('button', { name: 'Iniciar sesión' }).click()
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
    const saved = page.waitForResponse((response) =>
        response.url().endsWith('/api/v1/me/locale'),
    )
    await page.getByLabel('Language').selectOption('ca')
    expect((await saved).status()).toBe(200)
    await expect(page.locator('html')).toHaveAttribute('lang', 'ca')
    await expect(page.getByRole('heading', { name: 'Inici' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Inici' })).toBeVisible()
    await page.getByRole('button', { name: 'Tanca la sessió' }).click()
    await expect(
        page.getByRole('heading', { name: 'Iniciar sesión' }),
    ).toBeVisible()
})
