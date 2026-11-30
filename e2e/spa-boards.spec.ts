import type { Locator, Page } from '@playwright/test'
import { checkAccessibility } from './accessibility'
import { expect, submitLogin, test, type Account } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off' })

async function open(page: Page, account: Account, path: string) {
    await page.goto(path)
    await submitLogin(page, account)
    await expect(page).toHaveURL(path)
}

function cards(page: Page, prefix: string) {
    return page.locator('[data-record-id]').filter({
        has: page.getByRole('link', { name: new RegExp(prefix) }),
    })
}

async function names(records: Locator) {
    return records.getByRole('link').allTextContents()
}

async function drag(page: Page, source: Locator, target: Locator) {
    const id = await source.getAttribute('data-record-id')
    const handle = source.locator('.expedflow-drag-handle')
    await handle.scrollIntoViewIfNeeded()
    await target.scrollIntoViewIfNeeded()
    const [start, end] = await Promise.all([
        handle.boundingBox(),
        target.boundingBox(),
    ])
    if (!start || !end)
        throw new Error('The board drag endpoints were not visible')
    const x = end.x + end.width / 2
    const y = end.y + end.height / 2
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
    await page.mouse.down()
    try {
        await page.mouse.move(x, y, { steps: 20 })
        await page.mouse.move(x, y + 1)
        await expect(target.locator(`[data-record-id="${id}"]`)).toBeVisible()
    } finally {
        await page.mouse.up()
    }
}

test('case preferences stay private and real case drag changes the shared status', async ({
    page,
    browser,
    baseURL,
    createAccount,
}) => {
    const actor = createAccount('ordinary')
    const peer = createAccount('kanban-reorder')
    actor.createBoardCases()
    const prefix = actor.scope + '-n-list-'
    await open(page, actor, '/app/board')
    const own = cards(page, prefix)
    await expect(own).toHaveCount(3)
    const initial = await names(own)
    await own
        .nth(1)
        .getByRole('button', { name: /^Move / })
        .click()
    await page
        .getByRole('combobox', { name: 'Position', exact: true })
        .selectOption({ index: 0 })
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect
        .poll(() => names(own))
        .toEqual([initial[1], initial[0], ...initial.slice(2)])
    await page.reload()
    await expect
        .poll(() => names(own))
        .toEqual([initial[1], initial[0], ...initial.slice(2)])

    const context = await browser.newContext({ baseURL })
    try {
        const other = await context.newPage()
        await open(other, peer, '/app/board')
        await expect.poll(() => names(cards(other, prefix))).toEqual(initial)
        await cards(other, prefix)
            .first()
            .getByRole('button', { name: /^Move / })
            .press('Enter')
        await expect(
            other
                .getByRole('combobox', { name: 'Destination status' })
                .getByRole('option'),
        ).toHaveCount(1)
        await other
            .getByRole('button', { name: 'Cancel', exact: true })
            .press('Enter')
        const first = own.nth(0)
        const path = await first.getByRole('link').getAttribute('href')
        await first.getByRole('button', { name: /^Hide / }).click()
        await expect(own).toHaveCount(2)
        await other.reload()
        await expect.poll(() => names(cards(other, prefix))).toEqual(initial)
        await page
            .getByRole('button', { name: 'Show hidden cases (1)' })
            .click()
        await page.getByRole('button', { name: /^Reveal / }).click()
        await expect(own).toHaveCount(3)
        const caseId = await own.first().getAttribute('data-record-id')
        const moved = page.locator(
            `.expedflow-board [data-record-id="${caseId}"]`,
        )
        const destination = page.locator('[data-status-id]').nth(1)
        await drag(page, moved, destination)
        await expect(
            destination.locator(`[data-record-id="${caseId}"]`),
        ).toBeVisible()
        await other.reload()
        await expect(
            other
                .locator('[data-status-id]')
                .nth(1)
                .locator(`[data-record-id="${caseId}"]`),
        ).toBeVisible()
        if (!path) throw new Error('Missing case detail link')
        await page.goto(path)
        await expect(
            page.getByRole('link', { name: 'Task board' }),
        ).toBeVisible()
    } finally {
        await context.close()
    }
})

async function createTask(page: Page, name: string) {
    await page.getByRole('link', { name: 'Create task' }).click()
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
    await page
        .getByRole('combobox', { name: 'Destination status' })
        .selectOption({ index: 1 })
    await page.getByRole('button', { name: 'Save', exact: true }).press('Enter')
    await expect(page.getByRole('link', { name, exact: true })).toBeVisible()
}

test('real task drag to an empty status and keyboard moves are shared', async ({
    page,
    browser,
    baseURL,
    createAccount,
}) => {
    // This scenario creates two tasks and verifies three independent board reads.
    test.setTimeout(60_000)
    const actor = createAccount('ordinary')
    const peer = createAccount('kanban-reorder')
    actor.createBoardCases()
    await open(page, actor, '/app/board')
    const prefix = actor.scope + '-n-list-'
    await cards(page, prefix).first().getByRole('link').click()
    await page.getByRole('link', { name: 'Task board' }).click()
    await expect(
        page.getByRole('heading', { name: 'Task board' }),
    ).toBeVisible()
    const boardPath = new URL(page.url()).pathname
    await createTask(page, 'First shared task')
    await page.goto(boardPath)
    await createTask(page, 'Second shared task')
    await page.goto(boardPath)
    const columns = page.locator('[data-status-id]')
    const second = cards(page, 'Second shared task')
    await expect(second).toBeVisible()
    await drag(page, second, columns.nth(1))
    await expect(
        columns.nth(1).getByRole('link', { name: 'Second shared task' }),
    ).toBeVisible()

    const context = await browser.newContext({ baseURL })
    try {
        const other = await context.newPage()
        await open(other, peer, boardPath)
        await expect(
            other
                .locator('[data-status-id]')
                .nth(1)
                .getByRole('link', { name: 'Second shared task' }),
        ).toBeVisible()
        await expect(
            other.getByRole('link', { name: 'Create task', exact: true }),
        ).toHaveCount(0)
        await cards(other, 'Second shared task')
            .getByRole('button', { name: 'Move Second shared task' })
            .press('Enter')
        await other
            .getByRole('combobox', { name: 'Destination status' })
            .selectOption({ index: 0 })
        await other
            .getByRole('combobox', { name: 'Position', exact: true })
            .selectOption({ label: '1' })
        await other
            .getByRole('button', { name: 'Save', exact: true })
            .press('Enter')
        await expect
            .poll(() =>
                names(
                    other
                        .locator('[data-status-id]')
                        .first()
                        .locator('[data-record-id]'),
                ),
            )
            .toEqual(['Second shared task', 'First shared task'])
        await page.reload()
        await expect
            .poll(() =>
                names(
                    page
                        .locator('[data-status-id]')
                        .first()
                        .locator('[data-record-id]'),
                ),
            )
            .toEqual(['Second shared task', 'First shared task'])
    } finally {
        await context.close()
    }
})

test('populated case board and native move controls meet WCAG A and AA @a11y', async ({
    page,
    createAccount,
}) => {
    const actor = createAccount('ordinary')
    actor.createBoardCases()
    await page.setViewportSize({ width: 390, height: 800 })
    await open(page, actor, '/app/board')
    const card = cards(page, actor.scope + '-n-list-').first()
    await expect(card).toBeVisible()
    await checkAccessibility(page)
    await card.getByRole('button', { name: /^Move / }).press('Enter')
    await expect(page.getByRole('heading', { name: /^Move / })).toBeFocused()
    await checkAccessibility(page)
})

test('task details save a checklist, comment and separate assignment', async ({
    page,
    createAccount,
}) => {
    const actor = createAccount('ordinary')
    const peer = createAccount('ordinary')
    actor.createBoardCases()
    await open(page, actor, '/app/board')
    await cards(page, actor.scope + '-n-list-')
        .first()
        .getByRole('link')
        .click()
    await createTask(page, 'Task with related records')
    await page
        .getByRole('link', { name: 'Task with related records', exact: true })
        .click()
    const checklist = page.getByRole('region', { name: 'Task checklist' })
    await checklist
        .getByRole('textbox', { name: 'Add checklist item' })
        .fill('Review checklist')
    await checklist
        .getByRole('button', { name: 'Save', exact: true })
        .press('Enter')
    const complete = checklist.getByRole('checkbox', {
        name: 'Review checklist',
    })
    await expect(complete).toBeVisible()
    await complete.press('Space')
    await expect(complete).toBeChecked()

    const comments = page.getByRole('region', { name: 'Comments', exact: true })
    await comments
        .getByRole('textbox', { name: 'Add comment' })
        .fill('<plain text>')
    await comments
        .getByRole('button', { name: 'Save', exact: true })
        .press('Enter')
    await expect(
        comments.getByText('<plain text>', { exact: true }),
    ).toBeVisible()
    await expect(comments.getByText(actor.name, { exact: true })).toBeVisible()

    const assignments = page.getByRole('region', { name: 'Assignees' })
    await assignments.getByRole('checkbox', { name: peer.name }).check()
    await assignments
        .getByRole('button', { name: 'Save', exact: true })
        .press('Enter')
    await expect(
        assignments.getByRole('listitem').getByText(peer.name),
    ).toBeVisible()
    await page.reload()
    await expect(complete).toBeChecked()
    await expect(
        comments.getByText('<plain text>', { exact: true }),
    ).toBeVisible()
    await expect(
        assignments.getByRole('listitem').getByText(peer.name),
    ).toBeVisible()
})

test('an independently trashed task restores with its midnight schedule', async ({
    page,
    createAccount,
}) => {
    const actor = createAccount('ordinary')
    actor.createBoardCases()
    await open(page, actor, '/app/board')
    await cards(page, actor.scope + '-n-list-')
        .first()
        .getByRole('link')
        .click()
    await page.getByRole('link', { name: 'Create task' }).click()
    await page
        .getByRole('textbox', { name: 'Name', exact: true })
        .fill('Midnight review')
    await page
        .getByRole('combobox', { name: 'Destination status' })
        .selectOption({ index: 1 })
    await page.getByLabel('Scheduled date').fill('2028-02-29')
    await page.getByLabel('Scheduled time').fill('00:00')
    await page.getByRole('button', { name: 'Save', exact: true }).press('Enter')
    await page
        .getByRole('link', { name: 'Midnight review', exact: true })
        .click()
    await expect(page.getByText('2028-02-29 00:00:00')).toBeVisible()
    await page
        .getByRole('button', { name: 'Move to trash', exact: true })
        .click()
    await page
        .getByRole('group', { name: 'Move this record to the trash?' })
        .getByRole('button', { name: 'Move to trash', exact: true })
        .press('Enter')
    await page.getByRole('link', { name: 'Task trash', exact: true }).click()
    await expect(
        page.getByText('Midnight review', { exact: true }),
    ).toBeVisible()
    await expect(
        page.getByRole('button', { name: 'Delete permanently', exact: true }),
    ).toHaveCount(0)
    await page.getByRole('button', { name: 'Restore', exact: true }).click()
    await page
        .getByRole('group', { name: 'Restore this record?' })
        .getByRole('button', { name: 'Restore', exact: true })
        .press('Enter')
    await expect(
        page.getByText('Midnight review', { exact: true }),
    ).toHaveCount(0)
    await page.getByRole('link', { name: 'Task board', exact: true }).click()
    await page
        .getByRole('link', { name: 'Midnight review', exact: true })
        .click()
    await expect(page.getByText('2028-02-29 00:00:00')).toBeVisible()
})

test('task form, populated task board and deletion confirmation meet WCAG A and AA @a11y', async ({
    page,
    createAccount,
}) => {
    test.setTimeout(60_000)
    const actor = createAccount('ordinary')
    actor.createBoardCases()
    await page.setViewportSize({ width: 390, height: 800 })
    await open(page, actor, '/app/board')
    await cards(page, actor.scope + '-n-list-')
        .first()
        .getByRole('link')
        .click()
    await page.getByRole('link', { name: 'Task board', exact: true }).click()
    await expect(
        page.getByRole('heading', { name: 'Task board' }),
    ).toBeVisible()
    const boardPath = new URL(page.url()).pathname
    await page.getByRole('link', { name: 'Create task', exact: true }).click()
    const name = page.getByRole('textbox', { name: 'Name', exact: true })
    await expect(name).toBeVisible()
    await checkAccessibility(page)
    await name.fill('Accessible task')
    await page
        .getByRole('combobox', { name: 'Destination status' })
        .selectOption({ index: 1 })
    await page.getByRole('button', { name: 'Save', exact: true }).press('Enter')
    await expect(
        page.getByRole('link', { name: 'Accessible task', exact: true }),
    ).toBeVisible()
    await page.goto(boardPath)
    const task = page.getByRole('link', {
        name: 'Accessible task',
        exact: true,
    })
    await expect(task).toBeVisible()
    await checkAccessibility(page)
    await task.click()
    await page
        .getByRole('button', { name: 'Move to trash', exact: true })
        .press('Enter')
    const confirmation = page.getByRole('group', {
        name: 'Move this record to the trash?',
    })
    await expect(
        confirmation.getByRole('button', { name: 'Cancel' }),
    ).toBeFocused()
    await checkAccessibility(page)
})
