import { expect, submitLogin, test } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off' })

test('protects the app and completes a real browser session across reload, logout and revocation', async ({
    page,
    createAccount,
}) => {
    const account = createAccount()
    await page.goto('/app')
    await expect(page).toHaveURL(/\/login\?return=\/app$/)
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()

    await submitLogin(page, account, 'deliberately-invalid-password')
    await expect(page.getByRole('alert')).toContainText(
        'Check your email address and password',
    )
    await page.goto('/login?return=https%3A%2F%2Fother.example.test')
    const preflight = page.waitForResponse(
        (response) =>
            new URL(response.url()).pathname === '/sanctum/csrf-cookie',
    )
    const login = page.waitForRequest(
        (request) => new URL(request.url()).pathname === '/api/v1/auth/login',
    )
    await submitLogin(page, account)
    expect((await preflight).status()).toBe(204)
    const headers = await (await login).allHeaders()
    expect(Boolean(headers['x-xsrf-token'])).toBe(true)
    expect(Boolean(headers.authorization)).toBe(false)
    await expect(page).toHaveURL(/\/app$/)
    await expect(page.getByText(`Signed in as ${account.name}`)).toBeVisible()
    await page.reload()
    await expect(page.getByText(`Signed in as ${account.name}`)).toBeVisible()

    const denied = await page.request.get('/api/v1/permissions', {
        headers: { Accept: 'application/json', Referer: page.url() },
    })
    expect(denied.status()).toBe(403)
    expect(await denied.json()).toMatchObject({ code: 'forbidden' })
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()

    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await page.goto('/app')
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByText(account.name, { exact: false })).toHaveCount(0)

    const next = createAccount()
    await submitLogin(page, next)
    await expect(page.getByText(`Signed in as ${next.name}`)).toBeVisible()
    await expect(page.getByText(account.name, { exact: false })).toHaveCount(0)
    next.expire()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByText(next.name, { exact: false })).toHaveCount(0)
})
