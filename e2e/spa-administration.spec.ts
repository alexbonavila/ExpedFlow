import { randomBytes } from 'node:crypto'
import type { Locator, Page } from '@playwright/test'
import { expect, submitLogin, test, type Account } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off' })

const usersPath = '/app/administration/users'
const rolesPath = '/app/administration/roles'
const statusesPath = '/app/administration/statuses'
const templatesPath = '/app/templates'
const auditPath = '/app/administration/audit'

async function openAs(
    page: Page,
    account: Account,
    path: string,
    heading: string,
) {
    expect((await page.goto(path))?.status()).toBe(200)
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await submitLogin(page, account)
    await expect(
        page.getByRole('heading', { name: heading, exact: true }),
    ).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
}

async function secret(field: Locator, value: string) {
    try {
        await field.fill(value)
    } catch {
        throw new Error('The password control could not be filled.')
    }
}

async function saved(page: Page) {
    await expect(
        page.getByRole('status').filter({ hasText: 'Changes saved.' }),
    ).toBeVisible()
}

async function userFilter(page: Page, email: string) {
    await page
        .getByRole('searchbox', { name: 'Search', exact: true })
        .fill(email)
    await page.getByRole('button', { name: 'Apply filters' }).click()
}

async function selectRecord(region: Locator, name: string) {
    await region
        .getByRole('button', { name: `View ${name}`, exact: true })
        .click()
    await expect(
        region.getByRole('heading', { name, exact: true }),
    ).toBeVisible()
}

async function createNamed(region: Locator, label: string, name: string) {
    await region
        .getByRole('button', { name: label, exact: true })
        .first()
        .click()
    await region.getByLabel('Name', { exact: true }).fill(name)
    await region
        .locator('form')
        .getByRole('button', { name: label, exact: true })
        .click()
    await expect(
        region.getByRole('button', { name: `View ${name}`, exact: true }),
    ).toBeVisible()
}

async function denied(page: Page, path: string) {
    const response = await page.request.get(path, {
        headers: { Accept: 'application/json', Referer: page.url() },
    })
    expect(response.status()).toBe(403)
    expect(await response.json()).toMatchObject({ code: 'forbidden' })
}

async function addManagedAccount(page: Page, admin: Account) {
    const account = {
        ...admin,
        name: `${admin.scope}-managed`,
        email: `${admin.scope}@example.test`,
        password: randomBytes(24).toString('base64url'),
    }
    await openAs(page, admin, usersPath, 'Users')
    await page.getByRole('button', { name: 'Create account' }).click()
    const editor = page.getByRole('region', { name: 'Create account' })
    await editor.getByLabel('Name', { exact: true }).fill(account.name)
    await editor.getByLabel('Email address').fill(account.email)
    await editor.getByLabel('Language').selectOption('en')
    await secret(
        editor.getByLabel('Password', { exact: true }),
        account.password,
    )
    const creation = page.waitForResponse(
        (response) =>
            response.url().endsWith('/api/v1/users') &&
            response.request().method() === 'POST',
    )
    await editor.getByRole('button', { name: 'Create account' }).click()
    const response = await creation
    expect(response.status()).toBe(201)
    const { data } = (await response.json()) as { data: { id: number } }
    await userFilter(page, account.email)
    await expect(
        page.getByRole('button', { name: `Manage ${account.name}` }),
    ).toBeVisible()
    return { ...account, id: data.id }
}

test('admin creates and edits an account using its current profile', async ({
    page,
    createAccount,
}) => {
    const account = await addManagedAccount(page, createAccount('admin'))
    const edited = `${account.name}-edited`
    await page.getByRole('button', { name: `Manage ${account.name}` }).click()
    const profile = page.getByRole('region', { name: 'Edit account' })
    await profile.getByLabel('Name', { exact: true }).fill(edited)
    await profile.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
        page.getByRole('button', { name: `Manage ${edited}` }),
    ).toBeVisible()
})

test('admin disables and enables an account with real browser login effects', async ({
    page,
    browser,
    baseURL,
    createAccount,
}) => {
    const admin = createAccount('admin')
    const account = createAccount('ordinary')
    const profile = page.getByRole('region', { name: 'Edit account' })
    const context = await browser.newContext({ baseURL })
    try {
        const target = await context.newPage()
        await Promise.all([
            openAs(target, account, '/app', 'Home'),
            openAs(page, admin, usersPath, 'Users'),
        ])
        await userFilter(page, account.email)
        await page
            .getByRole('button', { name: `Manage ${account.name}` })
            .click()
        await profile.getByRole('button', { name: 'Disable account' }).click()
        await expect(
            profile.getByRole('group', { name: /ends their sessions/ }),
        ).toBeVisible()
        await profile
            .getByRole('button', { name: 'Confirm', exact: true })
            .click()
        await expect(
            page.getByRole('row', { name: new RegExp(account.name) }),
        ).toContainText('Inactive')
        await target.reload()
        await expect(
            target.getByRole('heading', { name: 'Sign in' }),
        ).toBeVisible()

        await page
            .getByRole('button', { name: `Manage ${account.name}` })
            .click()
        await profile.getByRole('button', { name: 'Enable account' }).click()
        await profile
            .getByRole('button', { name: 'Confirm', exact: true })
            .click()
        await expect(
            page.getByRole('row', { name: new RegExp(account.name) }),
        ).toContainText('Active')
        await submitLogin(target, account)
        await expect(
            target.getByRole('heading', { name: 'Home' }),
        ).toBeVisible()
    } finally {
        await context.close()
    }
})

test('admin replaces a password and revokes the existing session', async ({
    page,
    browser,
    baseURL,
    createAccount,
}) => {
    const admin = createAccount('admin')
    const account = createAccount('ordinary')
    const replacement = randomBytes(24).toString('base64url')
    const context = await browser.newContext({ baseURL })
    try {
        const target = await context.newPage()
        await Promise.all([
            openAs(target, account, '/app', 'Home'),
            openAs(page, admin, usersPath, 'Users'),
        ])
        await userFilter(page, account.email)
        await page
            .getByRole('button', { name: `Manage ${account.name}` })
            .click()
        await page.getByRole('button', { name: 'Replace password' }).click()
        const passwords = page.getByRole('region', { name: 'Replace password' })
        await secret(
            passwords.getByLabel('New password', { exact: true }),
            replacement,
        )
        await secret(passwords.getByLabel('Confirm new password'), replacement)
        await passwords
            .getByRole('button', { name: 'Replace password' })
            .click()
        await saved(page)
        await target.reload()
        await expect(
            target.getByRole('heading', { name: 'Sign in' }),
        ).toBeVisible()
        await submitLogin(target, account)
        await expect(target.getByRole('alert')).toContainText(
            'Check your email address and password',
        )
        await submitLogin(target, account, replacement)
        await expect(
            target.getByRole('heading', { name: 'Home' }),
        ).toBeVisible()
        await denied(target, '/api/v1/audit')
    } finally {
        await context.close()
    }
})

test('admin filters and opens an audit entry from a real account operation', async ({
    page,
    createAccount,
}) => {
    const account = await addManagedAccount(page, createAccount('admin'))
    expect((await page.goto(auditPath))?.status()).toBe(200)
    await page.getByLabel('Event', { exact: true }).selectOption('user.created')
    await page.getByLabel('Subject', { exact: true }).selectOption('user')
    await page.getByLabel('Subject ID').fill(String(account.id))
    await page.getByRole('button', { name: 'Apply filters' }).click()
    const row = page.getByRole('row').filter({ hasText: 'user.created' })
    await expect(row).toHaveCount(1)
    await row.getByRole('button', { name: /View entry/ }).click()
    await expect(page.getByRole('heading', { name: 'Changes' })).toBeVisible()
    await expect(
        page.getByRole('region', { name: /Audit entry/ }),
    ).toContainText(account.name)
    await expect(page.getByText('Operation ID', { exact: true })).toBeVisible()
})

async function addRole(page: Page, name: string) {
    await page.getByRole('button', { name: 'Create role' }).click()
    const newRole = page.getByRole('region', { name: 'Create role' })
    await newRole.getByLabel('Name', { exact: true }).fill(name)
    await expect(
        newRole.getByRole('checkbox', { name: /users.manage/ }),
    ).toBeDisabled()
    await newRole.getByRole('checkbox', { name: /statuses.view/ }).check()
    await newRole.getByRole('button', { name: 'Create role' }).click()
    await newRole.getByRole('button', { name: 'Confirm' }).click()
    await expect(
        page.getByRole('button', { name: `Manage ${name}` }),
    ).toBeVisible()
}

test('admin creates, renames and replaces grants while preserving restricted permission rules', async ({
    page,
    createAccount,
}) => {
    const admin = createAccount('admin')
    const label = `${admin.scope}-role`
    const edited = `${label}-edited`
    await openAs(page, admin, rolesPath, 'Roles')
    await addRole(page, label)
    await page.getByRole('button', { name: `Manage ${label}` }).click()
    const detail = page.getByRole('region', { name: 'Role details' })
    await detail.getByLabel('Name', { exact: true }).fill(edited)
    await detail.getByRole('button', { name: 'Rename role' }).click()
    await expect(
        page.getByRole('button', { name: `Manage ${edited}` }),
    ).toBeVisible()
    await detail.getByRole('checkbox', { name: /statuses.view/ }).uncheck()
    await detail
        .getByRole('button', { name: 'Role permissions', exact: true })
        .click()
    await detail.getByRole('button', { name: 'Confirm' }).click()
    await saved(page)
    await expect(
        detail.getByRole('checkbox', { name: /statuses.view/ }),
    ).not.toBeChecked()
    await detail.getByRole('button', { name: 'Delete role' }).press('Enter')
    await detail.getByRole('button', { name: 'Confirm' }).press('Enter')
    await expect(
        page.getByRole('button', { name: `Manage ${edited}` }),
    ).toHaveCount(0)
})

test('admin replaces role memberships and handles an assigned-role deletion conflict', async ({
    page,
    createAccount,
}) => {
    const admin = createAccount('admin')
    const target = createAccount('ordinary')
    const label = `${admin.scope}-role`
    await openAs(page, admin, rolesPath, 'Roles')
    await addRole(page, label)
    const membership = page.getByRole('region', {
        name: 'Account role membership',
    })
    const accountId = membership.getByLabel('Account ID')
    await accountId.fill(String(target.id))
    await accountId.press('Enter')
    const assigned = membership
        .getByRole('listitem')
        .getByText(label, { exact: true })
    await membership.getByRole('checkbox', { name: label, exact: true }).check()
    await membership
        .getByRole('button', { name: 'Save role membership' })
        .click()
    await membership.getByRole('button', { name: 'Confirm' }).click()
    await expect(assigned).toBeVisible()
    await expect(
        membership.getByRole('heading', { name: 'Effective permissions' }),
    ).toBeVisible()

    await page.getByRole('button', { name: `Manage ${label}` }).click()
    const detail = page.getByRole('region', { name: 'Role details' })
    await detail.getByRole('button', { name: 'Delete role' }).press('Enter')
    await detail.getByRole('button', { name: 'Confirm' }).click()
    await expect(page.getByRole('alert')).toContainText(
        'Remove all account assignments',
    )
    await detail.getByRole('button', { name: 'Cancel' }).click()
    await membership
        .getByRole('checkbox', { name: label, exact: true })
        .uncheck()
    await membership
        .getByRole('button', { name: 'Save role membership' })
        .click()
    await membership.getByRole('button', { name: 'Confirm' }).click()
    await expect(assigned).toHaveCount(0)
})

async function openTemplates(
    page: Page,
    account: Account,
    catalog?: 'blueprint' | 'checklist',
) {
    account.createType(catalog)
    await openAs(page, account, templatesPath, 'Task templates')
    const option = page.getByRole('option', { name: new RegExp(account.scope) })
    await expect(option).toBeAttached()
    await page
        .getByLabel('Case type', { exact: true })
        .selectOption({ label: (await option.textContent()) ?? '' })
    return page.getByRole('region', { name: 'Templates by case type' })
}

test('ordinary template manager creates, edits and reorders scoped templates', async ({
    page,
    createAccount,
}) => {
    const templates = await openTemplates(page, createAccount('ordinary'))
    await createNamed(templates, 'Create template', 'First blueprint')
    await createNamed(templates, 'Create template', 'Second blueprint')
    await templates
        .getByRole('button', { name: 'Move Second blueprint up' })
        .click()
    await templates.getByRole('button', { name: 'Save order' }).click()
    await expect(templates.getByRole('listitem').first()).toContainText(
        'Second blueprint',
    )
    await selectRecord(templates, 'First blueprint')
    await templates.getByRole('button', { name: 'Edit', exact: true }).click()
    await templates.getByLabel('Description').fill('A plain-text blueprint')
    await templates.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(templates.getByText('A plain-text blueprint')).toBeVisible()
})

test('ordinary template manager creates and reorders its nested checklist', async ({
    page,
    createAccount,
}) => {
    const templates = await openTemplates(
        page,
        createAccount('ordinary'),
        'blueprint',
    )
    await selectRecord(templates, 'First blueprint')
    const checklist = page.getByRole('region', { name: 'Checklist blueprint' })
    await createNamed(checklist, 'Add checklist item', 'First step')
    await createNamed(checklist, 'Add checklist item', 'Second step')
    await checklist.getByRole('button', { name: 'Move Second step up' }).click()
    await checklist.getByRole('button', { name: 'Save order' }).click()
    await expect(checklist.getByRole('listitem').first()).toContainText(
        'Second step',
    )
})

test('ordinary template manager edits and deletes a checklist item and its parent blueprint', async ({
    page,
    createAccount,
}) => {
    const templates = await openTemplates(
        page,
        createAccount('ordinary'),
        'checklist',
    )
    await selectRecord(templates, 'First blueprint')
    const checklist = page.getByRole('region', { name: 'Checklist blueprint' })
    await selectRecord(checklist, 'First step')
    await checklist.getByRole('button', { name: 'Edit', exact: true }).click()
    await checklist.getByLabel('Name', { exact: true }).fill('Updated step')
    await checklist.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
        checklist.getByRole('button', { name: 'View Updated step' }),
    ).toBeVisible()
    await checklist.getByRole('button', { name: 'Delete', exact: true }).click()
    await checklist
        .getByRole('button', { name: 'Confirm', exact: true })
        .click()
    await expect(
        checklist.getByRole('button', { name: 'View Updated step' }),
    ).toHaveCount(0)
    await templates.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(
        templates.getByText('Tasks already copied', { exact: false }),
    ).toBeVisible()
    await templates
        .getByRole('button', { name: 'Confirm', exact: true })
        .click()
    await expect(checklist).toHaveCount(0)
    await expect(
        templates.getByRole('button', { name: 'View First blueprint' }),
    ).toHaveCount(0)
})

test('ordinary accounts are denied administration and unknown UI paths remain 404', async ({
    page,
    createAccount,
}) => {
    await openAs(page, createAccount('ordinary'), '/app', 'Home')
    await denied(page, '/api/v1/roles')
    expect((await page.goto(rolesPath))?.status()).toBe(200)
    await expect(page.getByRole('alert')).toContainText(
        'You do not have permission',
    )
    expect((await page.goto('/app/administration/unknown'))?.status()).toBe(404)
    await expect(
        page.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible()
})

test('admin edits and reorders shared statuses and keeps localized records on reload', async ({
    page,
    createAccount,
}) => {
    const admin = createAccount('admin')
    await openAs(page, admin, statusesPath, 'Shared statuses')
    const label = `${admin.scope}-status`
    const edited = `${label}-edited`
    const other = `${label}-other`
    await admin.withStatusCatalog(async () => {
        try {
            await page.reload()
            const status = page.getByRole('region', { name: 'Status catalog' })
            await createNamed(status, 'Create status', label)
            await status
                .getByRole('button', { name: 'Edit', exact: true })
                .click()
            await status.getByLabel('Name', { exact: true }).fill(edited)
            await status
                .getByRole('button', { name: 'Save', exact: true })
                .click()
            await expect(
                status.getByRole('button', { name: `View ${edited}` }),
            ).toBeVisible()
            await createNamed(status, 'Create status', other)
            await status
                .getByRole('button', { name: `Move ${other} up` })
                .click()
            await status.getByRole('button', { name: 'Save order' }).click()
            await saved(page)
            await selectRecord(status, other)
            await status
                .getByRole('button', { name: 'Delete', exact: true })
                .click()
            await status
                .getByRole('button', { name: 'Confirm', exact: true })
                .click()
            await saved(page)
            await page.getByLabel('Language').selectOption('ca')
            await expect(
                page.getByRole('heading', { name: 'Estats compartits' }),
            ).toBeVisible()
            expect((await page.reload())?.status()).toBe(200)
            await expect(
                page.getByRole('heading', { name: 'Estats compartits' }),
            ).toBeVisible()
            await expect(
                page.getByRole('button', { name: `Mostra ${edited}` }),
            ).toBeVisible()
        } finally {
            admin.clearStatusCatalog()
        }
    })
})

test('status administration refreshes stale order and preserves a referenced status', async ({
    page,
    createAccount,
}) => {
    const admin = createAccount('admin')
    await openAs(page, admin, statusesPath, 'Shared statuses')
    const edited = `${admin.scope}-status-edited`
    const other = `${admin.scope}-status-other`
    await admin.withStatusCatalog(async () => {
        try {
            await page.reload()
            const status = page.getByRole('region', { name: 'Status catalog' })
            await createNamed(status, 'Create status', edited)
            await createNamed(status, 'Create status', other)
            await status
                .getByRole('button', { name: `Move ${other} up` })
                .click()
            admin.changeStatusCatalog()
            await status.getByRole('button', { name: 'Save order' }).click()
            await expect(page.getByRole('alert')).toContainText(
                'The catalog changed',
            )
            await page.getByRole('button', { name: 'Refresh records' }).click()
            await selectRecord(status, edited)
            await status
                .getByRole('button', { name: 'Delete', exact: true })
                .click()
            await status
                .getByRole('button', { name: 'Confirm', exact: true })
                .click()
            await expect(page.getByRole('alert')).toContainText(
                'including in the trash',
            )
            await status
                .getByRole('button', { name: 'Cancel', exact: true })
                .click()
        } finally {
            admin.clearStatusCatalog()
        }
    })
})

test('reader gets no mutation controls and loses protected data on a real revoked capability', async ({
    page,
    createAccount,
}) => {
    const reader = createAccount('reader')
    reader.createType()
    await openAs(page, reader, templatesPath, 'Task templates')
    const type = page.getByRole('option', { name: new RegExp(reader.scope) })
    await expect(type).toBeAttached()
    expect(await type.textContent()).toMatch(/^\d{2} · /)
    const label = (await type.textContent()) ?? ''
    await page.getByLabel('Case type', { exact: true }).selectOption({ label })
    await expect(page.getByText('No records found.')).toBeVisible()
    await expect(
        page.getByRole('button', { name: 'Create template' }),
    ).toHaveCount(0)
    await denied(page, '/api/v1/audit')
    await page
        .getByLabel('Case type', { exact: true })
        .selectOption({ index: 0 })
    reader.revokeReader()
    await page.getByLabel('Case type', { exact: true }).selectOption({ label })
    await expect(page.getByRole('alert')).toContainText(
        'You do not have permission',
    )
    await expect(page.getByLabel('Case type', { exact: true })).toHaveCount(0)
    await expect(page.getByText(`Signed in as ${reader.name}`)).toBeVisible()
    reader.expire()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await expect(page.getByText(reader.name, { exact: false })).toHaveCount(0)
})
