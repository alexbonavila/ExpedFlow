import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, submitLogin, test } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off' })

async function checkPage(page: Page) {
    const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    expect(results.violations).toEqual([])
}

test('public identity screens remain accessible at a narrow viewport @a11y', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByLabel('Email address')).toHaveAttribute(
        'aria-invalid',
        'true',
    )
    await checkPage(page)
    await page.getByRole('link', { name: 'Forgot your password?' }).click()
    await expect(
        page.getByRole('heading', { name: 'Recover your password' }),
    ).toBeVisible()
    await expect(page.getByRole('main')).toBeFocused()
    await checkPage(page)
    await page.goto('/reset-password')
    await expect(page.getByRole('alert')).toContainText(
        'invalid or has expired',
    )
    await checkPage(page)
})

test('the authenticated shell supports skip navigation, keyboard menus and desktop reflow @a11y', async ({
    page,
    createAccount,
}) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/login')
    await submitLogin(page, createAccount())
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
    const main = page.getByRole('main')
    await expect(main).toBeFocused()

    const skip = page.getByRole('link', { name: 'Skip to main content' })
    await skip.focus()
    await page.keyboard.press('Enter')
    await expect(main).toBeFocused()

    const menu = page.getByRole('button', { name: 'Menu' })
    await expect(menu).toHaveAttribute('aria-expanded', 'false')
    await expect(menu).toHaveCSS('transition-property', 'none')
    await checkPage(page)

    await menu.focus()
    await expect(menu).toHaveCSS('outline-style', 'solid')
    await expect(menu).toHaveCSS('outline-width', '3px')
    await checkPage(page)
    await page.keyboard.press('Enter')
    const navigation = page.getByRole('navigation', { name: 'Main navigation' })
    await expect(menu).toHaveAttribute('aria-expanded', 'true')
    await expect(navigation).toBeVisible()
    await checkPage(page)
    await navigation.getByRole('link', { name: 'Home' }).focus()
    await page.keyboard.press('Escape')
    await expect(navigation).toBeHidden()
    await expect(menu).toBeFocused()
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390)

    await main.focus()
    await menu.hover()
    await checkPage(page)
    await page.mouse.down()
    try {
        expect(await menu.evaluate((button) => button.matches(':active'))).toBe(
            true,
        )
        await checkPage(page)
    } finally {
        await page.mouse.up()
    }
    await expect(menu).toHaveAttribute('aria-expanded', 'true')

    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(navigation).toBeVisible()
    await expect(menu).toBeHidden()
    await checkPage(page)
})
