import { checkAccessibility, expectButtonContrast } from './accessibility'
import type { Page } from '@playwright/test'
import { expect, submitLogin, test, type Account } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off' })

async function openPath(
    page: Page,
    account: Account,
    path: string,
    heading: string,
) {
    expect((await page.goto(path))?.status()).toBe(200)
    await submitLogin(page, account)
    await expect(
        page.getByRole('heading', { name: heading, exact: true }),
    ).toBeVisible()
}

test('mobile account forms and expanded administration menu meet WCAG A and AA @a11y', async ({
    page,
    createAccount,
}) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await openPath(
        page,
        createAccount('admin'),
        '/app/administration/users',
        'Users',
    )
    const menu = page.getByRole('button', { name: 'Menu' })
    await menu.focus()
    await page.keyboard.press('Enter')
    await expect(menu).toHaveAttribute('aria-expanded', 'true')
    await checkAccessibility(page)
    await page.keyboard.press('Escape')
    await expect(menu).toBeFocused()
    await page.getByRole('button', { name: 'Create account' }).click()
    const editor = page.getByRole('region', { name: 'Create account' })
    await editor.getByRole('button', { name: 'Create account' }).press('Enter')
    await expect(editor.getByLabel('Name', { exact: true })).toHaveAttribute(
        'aria-invalid',
        'true',
    )
    await checkAccessibility(page)
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390)
})

test('role permissions and inline confirmation support keyboard use and meet WCAG A and AA @a11y', async ({
    page,
    createAccount,
}) => {
    const admin = createAccount('admin')
    await openPath(page, admin, '/app/administration/roles', 'Roles')
    await page.getByRole('button', { name: 'Create role' }).click()
    const newRole = page.getByRole('region', { name: 'Create role' })
    await newRole
        .getByLabel('Name', { exact: true })
        .fill(`${admin.scope}-role`)
    const capability = newRole.getByRole('checkbox', { name: /statuses.view/ })
    await capability.focus()
    await page.keyboard.press('Space')
    await expect(capability).toBeChecked()
    await checkAccessibility(page)
    await newRole.getByRole('button', { name: 'Create role' }).press('Enter')
    const confirmation = newRole.getByRole('group', {
        name: /selected permissions/,
    })
    const cancel = confirmation.getByRole('button', { name: 'Cancel' })
    await expect(cancel).toBeFocused()
    await expect(cancel).toHaveCSS('outline-style', 'solid')
    await expect(cancel).toHaveCSS('transition-property', 'none')
    await expectButtonContrast(cancel)
    await checkAccessibility(page)
    await page.keyboard.press('Tab')
    await expect(cancel).not.toBeFocused()
    await expectButtonContrast(cancel)
    await cancel.hover()
    await expectButtonContrast(cancel)
    await page.mouse.down()
    try {
        expect(
            await cancel.evaluate((button) => button.matches(':active')),
        ).toBe(true)
        await expectButtonContrast(cancel)
    } finally {
        await page.mouse.move(0, 0)
        await page.mouse.up()
    }
    await cancel.press('Enter')
    await expect(confirmation).toHaveCount(0)
})

test('keyboard status ordering and audit filter errors meet WCAG A and AA @a11y', async ({
    page,
    createAccount,
}) => {
    await openPath(
        page,
        createAccount('admin'),
        '/app/administration/statuses',
        'Shared statuses',
    )
    const order = page.getByRole('region', { name: 'Status catalog' })
    const down = order.getByRole('button', { name: /Move .+ down/ }).first()
    await down.focus()
    await page.keyboard.press('Enter')
    await expect(
        order.getByRole('button', { name: 'Save order' }),
    ).toBeVisible()
    await checkAccessibility(page)
    await order
        .getByRole('button', { name: 'Discard order changes' })
        .press('Enter')
    await expect(order.getByRole('button', { name: 'Save order' })).toHaveCount(
        0,
    )
    await page.getByRole('link', { name: 'Audit history' }).click()
    await page.getByLabel('Subject ID').fill('15')
    await page.getByRole('button', { name: 'Apply filters' }).click()
    await expect(page.getByLabel('Subject', { exact: true })).toHaveAttribute(
        'aria-invalid',
        'true',
    )
    await checkAccessibility(page)
})

test('the ordinary template management form and its linked errors meet WCAG A and AA @a11y', async ({
    page,
    createAccount,
}) => {
    const account = createAccount('ordinary')
    account.createType()
    await page.setViewportSize({ width: 390, height: 800 })
    await openPath(page, account, '/app/templates', 'Task templates')
    const option = page.getByRole('option', { name: new RegExp(account.scope) })
    await expect(option).toBeAttached()
    await page
        .getByLabel('Case type', { exact: true })
        .selectOption({ label: (await option.textContent()) ?? '' })
    const section = page.getByRole('region', { name: 'Templates by case type' })
    await section
        .getByRole('button', { name: 'Create template' })
        .press('Enter')
    await section
        .locator('form')
        .getByRole('button', { name: 'Create template' })
        .press('Enter')
    await expect(section.getByLabel('Name', { exact: true })).toHaveAttribute(
        'aria-invalid',
        'true',
    )
    await checkAccessibility(page)
})
