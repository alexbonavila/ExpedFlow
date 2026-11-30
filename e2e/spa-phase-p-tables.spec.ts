import { readFileSync } from 'node:fs'
import { expect, submitLogin, test } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off' })

test('sorts all applied case rows, changes local page size and downloads all matching rows in order', async ({
    page,
    createAccount,
}) => {
    const actor = createAccount('ordinary')
    actor.createCaseList()
    await page.goto('/app/cases')
    await submitLogin(page, actor)
    await expect(page).toHaveURL('/app/cases')

    await page.locator('#case-search').fill(actor.scope + '-n-')
    await page.getByRole('button', { name: 'Apply filters' }).click()
    const rows = page.locator('tbody tr')
    await expect(rows).toHaveCount(10)
    const listRequests: string[] = []
    page.on('request', (request) => {
        if (new URL(request.url()).pathname === '/api/v1/expedients')
            listRequests.push(request.url())
    })
    await page.getByRole('button', { name: 'Sort Code ascending' }).click()
    await page.getByRole('button', { name: 'Sort Code descending' }).click()
    await expect(rows.first()).toContainText('=' + actor.scope + '-n-formula')
    await page.getByLabel('Rows per page').selectOption('25')
    await expect(rows).toHaveCount(11)
    await page.getByLabel('Rows per page').selectOption('10')
    await page.getByRole('button', { name: 'Next page' }).click()
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText(actor.scope + '-n-list-1')

    const download = page.waitForEvent('download')
    const exportButton = page.getByRole('button', {
        name: 'Export filtered cases as CSV',
    })
    await exportButton.click()
    const file = await download
    expect(file.suggestedFilename()).toBe('expedflow-cases.csv')
    const csv = readFileSync((await file.path()) ?? '')
    expect([...csv.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const [header, formula, ...remainder] = csv
        .subarray(3)
        .toString('utf8')
        .trimEnd()
        .split('\r\n')
    expect(header).toBe(
        '"Code","Name","Case type","Requesting client","Represented client","Status","Created","Updated"',
    )
    expect(formula).toContain(`"'=${actor.scope}-n-formula"`)
    expect(remainder).toHaveLength(10)
    await page
        .getByRole('searchbox', { name: 'Search within results' })
        .fill('No result')
    await expect(exportButton).toBeDisabled()
    await expect(rows).toHaveCount(0)
    expect(listRequests).toEqual([])

    await page.goto('/app/case-types')
    await page.locator('#catalog-search').fill(actor.scope + '-n-list-type')
    await page.getByRole('button', { name: 'Apply filters' }).click()
    await expect(rows).toHaveCount(1)
    const code = await rows.first().getByRole('cell').first().textContent()
    expect(code?.trim()).toMatch(/^\d{2}$/)
    const exportType = page.waitForEvent('download')
    await page
        .getByRole('button', { name: 'Export filtered rows as CSV' })
        .click()
    const typeFile = await exportType
    expect(typeFile.suggestedFilename()).toBe('expedflow-case-types.csv')
    expect(readFileSync((await typeFile.path()) ?? '', 'utf8')).toBe(
        `\uFEFF"Name","Code"\r\n"${actor.scope}-n-list-type","${code?.trim()}"\r\n`,
    )
})
