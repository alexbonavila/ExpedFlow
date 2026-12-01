import { readFileSync } from 'node:fs'
import { chromium, expect } from '@playwright/test'

const [input, port] = process.argv.slice(2)
if (!/^[1-9][0-9]{3,4}$/.test(port) || Number(port) > 65535)
    throw new Error('Invalid loopback benchmark port')

const { accounts, scope } = JSON.parse(readFileSync(input, 'utf8'))
const actor = accounts[0]
const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
})
const context = await browser.newContext({ baseURL: 'http://127.0.0.1:' + port })
const page = await context.newPage()
const samples = {}
async function measure(name, action) {
    const start = performance.now()
    await action()
    samples[name] = Math.round(performance.now() - start)
}

try {
    await page.clock.setFixedTime(new Date('2028-02-29T12:00:00Z'))
    await page.goto('/app/cases')
    await page.getByLabel('Email address').fill(actor.email)
    await page.getByLabel('Password', { exact: true }).fill(actor.password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Cases', exact: true })).toBeVisible()
    const rows = page.locator('tbody tr')
    await expect(rows).toHaveCount(10)
    await measure('server_filter_ms', async () => {
        await page.locator('#case-search').fill(scope)
        const pending = page.waitForResponse((response) =>
            new URL(response.url()).searchParams.get('q') === scope,
        )
        await page.getByRole('button', { name: 'Apply filters', exact: true }).click()
        expect((await pending).ok()).toBe(true)
        await expect(rows).toHaveCount(10)
    })
    await measure('local_filter_ms', async () => {
        await page.getByRole('searchbox', { name: 'Search within results', exact: true }).fill(scope + '-case-239')
        await expect(rows).toHaveCount(1)
    })
    await page.getByRole('searchbox', { name: 'Search within results', exact: true }).fill('')
    await measure('next_page_ms', async () => {
        await page.getByRole('button', { name: 'Next page', exact: true }).click()
        await expect(rows.first()).toContainText(scope + '-case-10')
    })
    await measure('case_board_ms', async () => {
        await page.getByRole('link', { name: 'Case board', exact: true }).click()
        await expect(page.locator('[data-record-id]')).toHaveCount(220)
        await page.getByRole('button', { name: 'Show hidden cases (20)', exact: true }).click()
        await expect(page.getByRole('button', { name: /^Reveal / })).toHaveCount(20)
    })
    const calendarAssets = []
    page.on('request', (request) => {
        const path = new URL(request.url()).pathname
        if (/\/assets\/CalendarPage-[^/]+\.(js|css)$/.test(path))
            calendarAssets.push(path)
    })
    await measure('calendar_month_ms', async () => {
        await page.getByRole('link', { name: 'My task calendar', exact: true }).click()
        await expect(page.locator('a[href^="/app/tasks/"]').first()).toBeVisible()
    })
    await measure('calendar_agenda_ms', async () => {
        await page.getByRole('button', { name: 'Agenda', exact: true }).click()
        await expect(page.locator('ul.list-group > li')).toHaveCount(480)
    })
    expect(calendarAssets.length).toBeGreaterThanOrEqual(2)
    console.log(JSON.stringify({ samples, calendarAssets }))
} finally {
    await context.close()
    await browser.close()
}
