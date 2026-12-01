import type { Page, Response } from '@playwright/test'
import { checkAccessibility } from './accessibility'
import { expect, submitLogin, test, type Account } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off', actionTimeout: 10_000 })

const calendarPath = '/app/calendar'
const endpoint = '/api/v1/calendar/tasks'
const leapDay = new Date('2028-02-29T12:00:00Z')
const title = 'My task calendar'

function calendarResponse(response: Response) {
    return new URL(response.url()).pathname === endpoint
}

function control(page: Page, name: string) {
    return page.getByRole('button', { name, exact: true })
}

function agenda(page: Page) {
    return page
        .getByRole('region', { name: title, exact: true })
        .locator('.list-group')
}

async function signIn(page: Page, account: Account, path = calendarPath) {
    await page.goto(path)
    await submitLogin(page, account)
    await expect(page).toHaveURL(path)
}

test('calendar isolates actual assignments and reflects Phase O edits @calendar', async ({
    page,
    browser,
    baseURL,
    createAccount,
}) => {
    test.setTimeout(60_000)
    const actor = createAccount('ordinary')
    const peer = createAccount('ordinary')
    actor.createBoardCases()
    actor.createCalendarTasks(peer)
    const otherContext = await browser.newContext({
        baseURL,
        timezoneId: 'Europe/Madrid',
    })
    try {
        const other = await otherContext.newPage()
        await Promise.all([
            page.clock.setFixedTime(leapDay),
            other.clock.setFixedTime(leapDay),
        ])
        const csp: string[] = []
        const lazy: string[] = []
        page.on('console', (message) => {
            if (
                new URL(page.url()).pathname === calendarPath &&
                /Content Security Policy|violates.*directive/i.test(
                    message.text(),
                )
            )
                csp.push(message.text())
        })
        page.on('request', (request) => {
            if (
                /\/assets\/CalendarPage-[^/]+\.(js|css)$/.test(
                    new URL(request.url()).pathname,
                )
            )
                lazy.push(request.url())
        })
        await signIn(page, actor, '/app/board')
        const hide = control(page, 'Hide ' + actor.scope + '-n-list-1')
        await expect(hide).toBeVisible()
        await hide.press('Enter')
        await expect(hide).toHaveCount(0)
        expect(lazy).toEqual([])
        const range = page.waitForResponse(calendarResponse)
        await page.getByRole('link', { name: title }).click()
        const month = new URL((await range).url())
        expect([...month.searchParams]).toEqual([
            ['from', '2028-01-31'],
            ['to', '2028-03-12'],
        ])
        expect(lazy.some((url) => url.endsWith('.js'))).toBe(true)
        await expect(
            page.getByRole('link', { name: /All day Personal all day/ }),
        ).toBeVisible()
        const midnight = page.getByRole('link', {
            name: /00:00 Shared midnight/,
        })
        await expect(midnight).toBeVisible()
        const taskPath = await midnight.getAttribute('href')
        expect(taskPath).toMatch(/^\/app\/tasks\/[1-9]\d*$/)
        await midnight.press('Enter')
        await expect(page).toHaveURL(taskPath!)
        await expect(
            page.getByRole('heading', { name: 'Shared midnight', exact: true }),
        ).toBeVisible()

        await signIn(other, peer)
        await control(other, 'Agenda').click()
        await expect(agenda(other)).toContainText('Peer only')
        await expect(agenda(other)).toContainText('00:00')
        await expect(agenda(other)).toContainText('Shared midnight')
        await expect(agenda(other)).not.toContainText('Personal all day')

        const assignments = page.getByRole('region', {
            name: 'Assignees',
            exact: true,
        })
        await assignments.getByRole('checkbox', { name: peer.name }).uncheck()
        const updated = page.waitForResponse(
            (response) =>
                response.request().method() === 'PUT' &&
                response.url().endsWith('/assignees'),
        )
        await assignments
            .getByRole('button', { name: 'Save', exact: true })
            .click()
        expect((await updated).ok()).toBe(true)
        await control(other, 'Refresh records').click()
        await expect(agenda(other)).toContainText('Peer only')
        await expect(agenda(other)).not.toContainText('Shared midnight')

        await control(page, 'Edit task').click()
        const form = page
            .locator('form')
            .filter({ has: page.locator('input[type=date]') })
        await form.locator('input[type=date]').fill('2028-03-01')
        await form.locator('input[type=time]').fill('09:45:00')
        const scheduled = page.waitForResponse(
            (response) =>
                response.request().method() === 'PATCH' &&
                response.url().endsWith(taskPath!.replace('/app', '/api/v1')),
        )
        await form
            .getByRole('button', { name: 'Save', exact: true })
            .press('Enter')
        expect((await scheduled).ok()).toBe(true)
        await expect(form).toHaveCount(0)

        await page.getByRole('link', { name: title }).click()
        await control(page, 'Week').click()
        await expect(control(page, 'Week')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
        await control(page, 'Day').click()
        await expect(control(page, 'Day')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
        await expect(
            page.getByRole('link', { name: /Personal all day/ }),
        ).toBeVisible()
        await control(page, 'Agenda').click()
        await expect(agenda(page)).toContainText('09:45')
        await expect(agenda(page)).toContainText('Shared midnight')
        await expect(agenda(page)).toContainText('Personal all day')
        for (const excluded of [
            'Peer only',
            'Unassigned calendar task',
            'Undated calendar task',
            'Trashed calendar task',
            'Deleted parent calendar task',
        ])
            await expect(agenda(page)).not.toContainText(excluded)
        const caseLink = agenda(page)
            .getByRole('link', { name: new RegExp(actor.scope + '-n-list-1') })
            .first()
        const casePath = await caseLink.getAttribute('href')
        const caseLabel = await caseLink.innerText()
        await caseLink.click()
        await expect(page).toHaveURL(casePath!)
        await expect(
            page.getByRole('heading', { name: caseLabel, exact: true }),
        ).toBeVisible()
        await page.goto(taskPath!)
        await control(page, 'Edit task').click()
        const date = form.locator('input[type=date]')
        await form
            .getByRole('button', { name: 'Clear scheduled date' })
            .press('Enter')
        await expect(date).toHaveValue('')
        expect(
            await form.evaluate((element: HTMLFormElement) =>
                element.checkValidity(),
            ),
        ).toBe(true)
        const cleared = page.waitForResponse(
            (response) => response.request().method() === 'PATCH',
        )
        await form
            .getByRole('textbox', { name: 'Name', exact: true })
            .press('Enter')
        expect((await cleared).ok()).toBe(true)
        await page.getByRole('link', { name: title }).click()
        await control(page, 'Agenda').click()
        await control(page, 'Refresh records').click()
        await expect(agenda(page)).toContainText('Personal all day')
        await expect(agenda(page)).not.toContainText('Shared midnight')
        expect(csp).toEqual([])
    } finally {
        await otherContext.close()
    }
})

test('calendar civil time survives DST, year navigation and localization @calendar', async ({
    browser,
    baseURL,
    createAccount,
}) => {
    test.setTimeout(60_000)
    const actor = createAccount('ordinary')
    const peer = createAccount()
    actor.createBoardCases()
    actor.createCalendarTasks(peer)
    for (const timezoneId of ['Europe/Madrid', 'America/Los_Angeles']) {
        const context = await browser.newContext({ baseURL, timezoneId })
        try {
            const page = await context.newPage()
            await page.clock.setFixedTime(new Date('2028-03-26T12:00:00Z'))
            await signIn(page, actor)
            await expect(
                page.getByRole('link', { name: /02:30 DST gap calendar task/ }),
            ).toBeVisible()
            await control(page, 'Day').click()
            await expect(
                page.getByRole('link', { name: /02:30 DST gap calendar task/ }),
            ).toBeVisible()
            await page.clock.setFixedTime(new Date('2028-12-31T12:00:00Z'))
            await control(page, 'Today').click()
            await control(page, 'Next period').click()
            await expect(
                page.getByRole('link', {
                    name: /23:59 Year boundary calendar task/,
                }),
            ).toBeVisible()
            await control(page, 'Previous period').click()
            await expect(
                page.getByRole('link', { name: /Year boundary calendar task/ }),
            ).toHaveCount(0)
            await control(page, 'Month').click()
            if (timezoneId === 'America/Los_Angeles') {
                await page.getByLabel('Language').selectOption('es')
                await expect(
                    page.getByRole('heading', {
                        name: 'Mi calendario de tareas',
                    }),
                ).toBeVisible()
                await page.getByLabel('Idioma').selectOption('ca')
                await expect(
                    page.getByRole('heading', {
                        name: 'El meu calendari de tasques',
                    }),
                ).toBeVisible()
                await expect(control(page, 'Mes')).toHaveAttribute(
                    'aria-pressed',
                    'true',
                )
            }
        } finally {
            await context.close()
        }
    }
})

test('missing any required grant prevents calendar data loading @calendar', async ({
    browser,
    baseURL,
    createAccount,
}) => {
    test.setTimeout(60_000)
    for (const missing of ['expedients.view', 'tasks.view', 'calendar.view']) {
        const actor = createAccount()
        actor.calendarGrants(missing)
        const context = await browser.newContext({ baseURL })
        try {
            const page = await context.newPage()
            const requests: string[] = []
            page.on('request', (request) => {
                if (new URL(request.url()).pathname === endpoint)
                    requests.push(request.url())
            })
            await signIn(page, actor)
            await expect(page.getByRole('alert')).toContainText(
                'You do not have permission',
            )
            await expect(page.getByRole('link', { name: title })).toHaveCount(0)
            expect(requests).toEqual([])
        } finally {
            await context.close()
        }
    }
})

test('calendar rejects malformed data and clears on expiry and account changes @calendar', async ({
    page,
    createAccount,
}) => {
    const actor = createAccount('ordinary')
    const peer = createAccount()
    peer.calendarGrants()
    actor.createBoardCases()
    actor.createCalendarTasks(peer)
    await page.clock.setFixedTime(leapDay)
    await signIn(page, actor)
    await control(page, 'Agenda').click()
    await expect(agenda(page)).toContainText('Personal all day')
    await page.route(
        '**/api/v1/calendar/tasks?*',
        (route) => route.fulfill({ json: { data: [{ id: 'invalid' }] } }),
        { times: 1 },
    )
    await control(page, 'Refresh records').click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(agenda(page)).toHaveCount(0)
    await control(page, 'Try again').click()
    await expect(agenda(page)).toContainText('Personal all day')
    let release!: () => void
    let received!: () => void
    let finished!: () => void
    const paused = new Promise<void>((resolve) => {
        release = resolve
    })
    const captured = new Promise<void>((resolve) => {
        received = resolve
    })
    const delivered = new Promise<void>((resolve) => {
        finished = resolve
    })
    await page.route(
        '**/api/v1/calendar/tasks?*',
        async (route) => {
            const response = await route.fetch()
            received()
            try {
                await paused
                await route.fulfill({ response })
            } finally {
                finished()
            }
        },
        { times: 1 },
    )
    try {
        await control(page, 'Refresh records').click()
        await captured
        await control(page, 'Next period').click()
        await expect(
            page.getByText('No assigned tasks in this period.'),
        ).toBeVisible()
    } finally {
        release()
    }
    await delivered
    await expect(agenda(page)).toHaveCount(0)
    await control(page, 'Previous period').click()
    await expect(agenda(page)).toContainText('Personal all day')
    actor.expire()
    await control(page, 'Refresh records').click()
    await expect(page).toHaveURL('/login?return=/app/calendar')
    await submitLogin(page, peer)
    await control(page, 'Agenda').click()
    await expect(agenda(page)).toContainText('Peer only')
    await expect(agenda(page)).not.toContainText('Personal all day')
    await agenda(page)
        .getByRole('link', { name: 'Peer only', exact: true })
        .click()
    await expect(
        page.getByRole('heading', { name: 'Peer only', exact: true }),
    ).toBeVisible()
    await expect(control(page, 'Edit task')).toHaveCount(0)

    await page.getByRole('link', { name: title }).click()
    await control(page, 'Agenda').click()
    await expect(agenda(page)).toContainText('Peer only')
    peer.calendarGrants('calendar.view')
    const forbidden = page.waitForResponse(calendarResponse)
    await control(page, 'Refresh records').click()
    expect((await forbidden).status()).toBe(403)
    await expect(page.getByRole('alert')).toContainText(
        'You do not have permission',
    )
    await expect(agenda(page)).toHaveCount(0)
    await expect(page.getByRole('link', { name: title })).toHaveCount(0)
})

test('calendar grid and agenda support keyboard focus and axe @a11y @calendar', async ({
    page,
    createAccount,
}) => {
    const actor = createAccount('ordinary')
    const peer = createAccount()
    actor.createBoardCases()
    actor.createCalendarTasks(peer)
    await page.clock.setFixedTime(leapDay)
    await page.setViewportSize({ width: 390, height: 800 })
    await signIn(page, actor)
    const month = page.getByRole('link', { name: /00:00 Shared midnight/ })
    await expect(month).toBeVisible()
    await checkAccessibility(page)
    await control(page, 'Agenda').press('Enter')
    await expect(control(page, 'Agenda')).toBeFocused()
    const link = agenda(page).getByRole('link', {
        name: 'Shared midnight',
        exact: true,
    })
    await expect(link).toBeVisible()
    const precedingCase = agenda(page)
        .getByRole('link', { name: /-n-list-1$/ })
        .first()
    await precedingCase.focus()
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    const outline = await link.evaluate(
        (element) => getComputedStyle(element).outlineStyle,
    )
    expect(outline).toBe('solid')
    await checkAccessibility(page)
    await link.press('Enter')
    await expect(
        page.getByRole('heading', { name: 'Shared midnight', exact: true }),
    ).toBeVisible()
})
