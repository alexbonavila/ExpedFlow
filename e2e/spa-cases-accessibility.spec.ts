import { checkAccessibility, expectButtonContrast } from './accessibility'
import { expect, submitLogin, test } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off' })

test('supports keyboard case actions and accessible confirmation, storage and responsive tables @a11y', async ({
    page,
    createAccount,
}) => {
    const account = createAccount('ordinary')
    account.createCaseList()
    await page.goto('/app/cases')
    await submitLogin(page, account)
    await expect(
        page.getByRole('heading', { name: 'Cases', exact: true }),
    ).toBeVisible()
    await page.locator('#case-search').fill(account.scope + '-n-list-1')
    await page.getByRole('button', { name: 'Apply filters' }).click()
    const table = page.getByRole('region', { name: 'Cases', exact: true })
    await expect(
        table.getByRole('row').filter({
            has: page.getByRole('cell', {
                name: account.scope + '-n-list-1',
                exact: true,
            }),
        }),
    ).toBeVisible()
    const nameSort = table.getByRole('button', { name: 'Sort Name ascending' })
    await nameSort.focus()
    await page.keyboard.press('Enter')
    await expect(
        table.getByRole('columnheader', {
            name: 'Sort Name descending',
            exact: true,
        }),
    ).toHaveAttribute('aria-sort', 'ascending')
    await expect(
        table.getByRole('button', { name: 'Sort Name descending' }),
    ).toBeFocused()
    await checkAccessibility(page)

    await page.setViewportSize({ width: 375, height: 812 })
    await expect(table).toBeVisible()
    expect(
        await table.evaluate(
            (element) => element.scrollWidth > element.clientWidth,
        ),
    ).toBe(true)
    const row = table.getByRole('row').filter({
        has: page.getByRole('cell', {
            name: account.scope + '-n-list-1',
            exact: true,
        }),
    })
    const link = row.getByRole('link', { name: /^Open case / })
    await link.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
    const storage = page.getByRole('region', { name: 'Case storage' })
    await expect(storage.getByLabel('File to upload')).toBeVisible()
    await checkAccessibility(page)

    const removal = page.getByRole('button', {
        name: 'Move to trash',
        exact: true,
    })
    await removal.focus()
    await page.keyboard.press('Enter')
    const confirmation = page.getByRole('group', {
        name: /Its active tasks will move/,
    })
    const cancel = confirmation.getByRole('button', { name: 'Cancel' })
    const confirm = confirmation.getByRole('button', {
        name: 'Move to trash',
        exact: true,
    })
    await expect(cancel).toBeFocused()
    await expectButtonContrast(confirm)
    await checkAccessibility(page)
    await page.keyboard.press('Tab')
    await expect(confirm).toBeFocused()
    await expectButtonContrast(confirm)
    await confirm.hover()
    await expectButtonContrast(confirm)
    await cancel.focus()
    await page.keyboard.press('Enter')
    await expect(removal).toBeFocused()
})

test('associates visible validation feedback with shared form controls @a11y', async ({
    page,
    createAccount,
}) => {
    const account = createAccount('ordinary')
    await page.goto('/app/clients')
    await submitLogin(page, account)
    const add = page.getByRole('button', { name: 'Add', exact: true })
    await expect(add).toBeVisible()
    await add.focus()
    await page.keyboard.press('Enter')
    const name = page.getByLabel('Name', { exact: true })
    await expect(name).toBeFocused()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(name).toHaveAttribute('aria-invalid', 'true')
    await expect(name).toHaveAccessibleDescription(
        'Enter a name between 1 and 255 characters.',
    )
    await checkAccessibility(page)
})
