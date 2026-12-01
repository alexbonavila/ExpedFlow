import { mkdirSync, readFileSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, submitLogin, test, type Account } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off' })

async function login(page: Page, account: Account, path = '/app') {
    await page.goto(path)
    await submitLogin(page, account)
    await expect(page).toHaveURL(path)
}

async function write(page: Page, path: string, data?: object) {
    const cookie = (await page.context().cookies()).find(
        ({ name }) => name === 'XSRF-TOKEN',
    )
    expect(cookie?.value).toBeTruthy()
    return page.request.post(path, {
        data,
        headers: {
            Accept: 'application/json',
            Referer: page.url(),
            'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? ''),
        },
    })
}

test('ordinary users manage clients, case types and tags through the application', async ({
    page,
    createAccount,
    browserName,
}) => {
    const account = createAccount('ordinary')
    const prefix = account.scope + '-n-'
    await login(page, account, '/app/clients')
    await expect(
        page
            .getByRole('navigation', { name: 'Main navigation' })
            .getByRole('link', { name: 'Cases', exact: true }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByLabel('Name', { exact: true })).toHaveAttribute(
        'aria-invalid',
        'true',
    )
    await page.getByLabel('Name', { exact: true }).fill(prefix + 'client')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.locator('#catalog-search').fill(prefix)
    await page.getByRole('button', { name: 'Apply filters' }).click()
    const client = page.getByRole('row').filter({ hasText: prefix + 'client' })
    await expect(client).toBeVisible()
    await client
        .getByRole('button', { name: 'Edit ' + prefix + 'client' })
        .click()
    await page
        .getByLabel('Name', { exact: true })
        .fill(prefix + 'client-edited')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
        page.getByRole('row').filter({ hasText: prefix + 'client-edited' }),
    ).toBeVisible()

    await page.getByRole('link', { name: 'Case types', exact: true }).click()
    await expect(
        page.getByRole('heading', { name: 'Case types', exact: true }),
    ).toBeVisible()
    const response = await page.request.get('/api/v1/expedient-types', {
        headers: { Accept: 'application/json', Referer: page.url() },
    })
    expect(response.ok()).toBe(true)
    const highest = { chromium: 99, firefox: 89, webkit: 79 }[browserName]
    const occupied = new Set(
        (await response.json()).data.map((item: { code: string }) => item.code),
    )
    const available = Array.from({ length: 10 }, (_, index) =>
        String(highest - index).padStart(2, '0'),
    ).find((code) => !occupied.has(code))
    expect(available).toBeDefined()
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await page.getByLabel('Name', { exact: true }).fill(prefix + 'type')
    await page.getByLabel('Code', { exact: true }).fill(available ?? '')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.locator('#catalog-search').fill(prefix)
    await page.getByRole('button', { name: 'Apply filters' }).click()
    await page.getByRole('button', { name: 'Edit ' + prefix + 'type' }).click()
    await expect(page.getByLabel('Code', { exact: true })).toHaveAttribute(
        'readonly',
        '',
    )
    await expect(page.getByLabel('Code', { exact: true })).toHaveValue(
        available ?? '',
    )
    await page.getByLabel('Name', { exact: true }).fill(prefix + 'type-edited')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(
        page.getByRole('row').filter({ hasText: prefix + 'type-edited' }),
    ).toBeVisible()

    await page.getByRole('link', { name: 'Tags', exact: true }).click()
    await expect(
        page.getByRole('heading', { name: 'Tags', exact: true }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await page.getByLabel('Name', { exact: true }).fill(prefix + 'tag')
    await page
        .getByRole('textbox', { name: 'Color (#RRGGBB)', exact: true })
        .fill('#3388CC')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.locator('#catalog-search').fill(prefix)
    await page.getByRole('button', { name: 'Apply filters' }).click()
    await expect(
        page.getByRole('row').filter({ hasText: prefix + 'tag' }),
    ).toContainText('#3388CC')
    await page.getByRole('button', { name: 'Delete ' + prefix + 'tag' }).click()
    const confirmation = page.getByRole('group', {
        name: /links from active and trashed cases/,
    })
    await expect(
        confirmation.getByRole('button', { name: 'Cancel' }),
    ).toBeFocused()
    await confirmation
        .getByRole('button', { name: 'Delete', exact: true })
        .click()
    await expect(page.getByText('Record deleted.')).toBeVisible()
})

test('creates and edits a case, copies its blueprint, retries storage and uploads without overwriting', async ({
    page,
    createAccount,
}) => {
    test.setTimeout(60_000)
    const blockedImages: string[] = []
    page.on('console', (message) => {
        if (
            /img-src/i.test(message.text()) &&
            /data:image/i.test(message.text())
        ) {
            blockedImages.push(message.text())
        }
    })
    const actor = createAccount('ordinary')
    const prefix = actor.scope + '-n-'
    actor.createType('checklist')
    await login(page, actor, '/app/cases/new')
    for (const name of [prefix + 'requester', prefix + 'represented']) {
        const response = await write(page, '/api/v1/clients', { name })
        expect(response.status()).toBe(201)
    }
    const tag = await write(page, '/api/v1/tags', {
        name: prefix + 'label',
        color: '#113355',
    })
    expect(tag.status()).toBe(201)
    await page.reload()
    const id = (name: string) => page.locator(`#case-form-${name}`)
    await page.getByLabel('Name', { exact: true }).fill(prefix + 'case')
    await id('expedient_type_id').selectOption({ label: actor.scope + '-type' })
    await expect(id('expedient_type_id')).toHaveCSS('background-image', 'none')
    expect(blockedImages).toEqual([])
    await id('requester_client_id').selectOption({
        label: prefix + 'requester',
    })
    await id('represented_client_id').selectOption({
        label: prefix + 'represented',
    })
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(id('status_id')).toHaveAttribute('aria-invalid', 'true')
    await id('status_id').selectOption({ index: 1 })
    await page.getByLabel('Copy the task templates for this case type').check()
    await expect(
        page.getByText('First blueprint', { exact: false }),
    ).toBeVisible()
    await page
        .getByLabel('Initial status of copied tasks')
        .selectOption({ index: 1 })
    const created = page.waitForResponse(
        (response) =>
            response.url().endsWith('/api/v1/expedients') &&
            response.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    const creation = await created
    expect(creation.status()).toBe(201)
    const { data, storage } = await creation.json()
    expect(storage).toMatchObject({
        status: 'failed',
        code: 'storage_template_missing',
    })
    await expect(
        page.getByRole('heading', { name: `Case created · ${data.code}` }),
    ).toBeFocused()
    await expect(
        page.getByText(
            'The case was saved. Storage setup still needs attention.',
        ),
    ).toBeVisible()
    const tasks = await page.request.get(
        `/api/v1/expedients/${data.id}/tasks`,
        { headers: { Accept: 'application/json', Referer: page.url() } },
    )
    expect(tasks.status()).toBe(200)
    const copied = (await tasks.json()).data
    expect(copied).toHaveLength(1)
    expect(copied[0].name).toBe('First blueprint')
    const checklist = await page.request.get(
        `/api/v1/tasks/${copied[0].id}/checklist`,
        { headers: { Accept: 'application/json', Referer: page.url() } },
    )
    expect(checklist.status()).toBe(200)
    expect((await checklist.json()).data).toMatchObject([
        { name: 'First step' },
    ])

    const root = process.env.EXPEDFLOW_BROWSER_STORAGE_ROOT
    if (
        !root ||
        !/^\/tmp\/expedflow-browser-[a-f0-9]{24}$/.test(root) ||
        !/^\d{9}$/.test(data.code)
    ) {
        throw new Error('Missing guarded browser storage fixture')
    }
    const template = join(root, 'PLANTILLAS', data.code.slice(-2))
    mkdirSync(template, { mode: 0o700 })
    try {
        await page.getByRole('button', { name: 'Retry storage setup' }).click()
        await expect(page.getByText('Case storage is ready.')).toBeVisible()
    } finally {
        rmdirSync(template)
    }
    const sample = {
        name: 'sample.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.7\n% Synthetic browser fixture\n%%EOF\n'),
    }
    const file = page.getByLabel('File to upload')
    await file.setInputFiles(sample)
    await page.getByRole('button', { name: 'Upload file' }).click()
    await expect(page.getByText('Upload confirmed.')).toBeVisible()
    const target = join(
        root,
        'EXPEDIENTES',
        `${data.code} ${prefix}case`,
        sample.name,
    )
    expect(readFileSync(target)).toEqual(sample.buffer)
    await file.setInputFiles(sample)
    await page.getByRole('button', { name: 'Upload file' }).click()
    await expect(
        page.getByText(
            'A file with this name already exists. This does not confirm a previous upload.',
        ),
    ).toBeVisible()
    expect(readFileSync(target)).toEqual(sample.buffer)

    await page.getByRole('link', { name: 'View case', exact: true }).click()
    const label = page.getByRole('checkbox', { name: prefix + 'label' })
    await label.check()
    await expect(label).toBeChecked()
    await expect(label).toHaveCSS('background-image', 'none')
    expect(blockedImages).toEqual([])
    await page.getByRole('button', { name: 'Save tags' }).click()
    await expect(page.getByText('Tag membership saved.')).toBeVisible()
    await expect(page.locator('dl')).toContainText(prefix + 'label')
    await page.getByRole('checkbox', { name: prefix + 'label' }).uncheck()
    await page.getByRole('button', { name: 'Save tags' }).click()
    await expect(page.locator('dl')).not.toContainText(prefix + 'label')
    await page.getByRole('link', { name: 'Edit case', exact: true }).click()
    await page.getByLabel('Name', { exact: true }).fill(prefix + 'case-edited')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Case updated.')).toBeVisible()
    await expect(page.getByText(data.code, { exact: true })).toBeVisible()

    await page.goto('/app/clients')
    await page.locator('#catalog-search').fill(prefix + 'requester')
    await page.getByRole('button', { name: 'Apply filters' }).click()
    await page
        .getByRole('button', { name: 'Delete ' + prefix + 'requester' })
        .click()
    await page
        .getByRole('group', { name: /Delete .*requester/ })
        .getByRole('button', { name: 'Delete', exact: true })
        .click()
    await expect(page.getByRole('alert')).toContainText('referenced by a case')

    await page.goto('/app/incidents')
    await page.getByLabel('Case code at the time').fill(data.code)
    await page.getByLabel('Operation').selectOption('samba_provision')
    await page
        .getByLabel('Incident type')
        .selectOption('storage_template_missing')
    await page.getByRole('button', { name: 'Apply filters' }).click()
    const incident = page.getByRole('row').filter({ hasText: data.code })
    await expect(incident).toHaveCount(1)
    await incident.getByRole('link').click()
    await expect(
        page.getByRole('heading', { name: /^Storage incident / }),
    ).toBeVisible()
    await expect(page.getByText(data.code, { exact: true })).toBeVisible()

    const active = `/app/cases/${data.id}`
    const trash = `/app/cases/trash/${data.id}`
    await page.goto(active)
    await page
        .getByRole('button', { name: 'Move to trash', exact: true })
        .click()
    await page
        .getByRole('group', { name: /Its active tasks will move/ })
        .getByRole('button', { name: 'Move to trash' })
        .click()
    await expect(page.getByText('Case moved to the trash.')).toBeVisible()
    await page.goto(trash)
    await expect(
        page.getByRole('button', { name: 'Permanently delete' }),
    ).toHaveCount(0)
    const denied = await write(
        page,
        `/api/v1/expedients/${data.id}/force-delete`,
    )
    expect(denied.status()).toBe(403)
    await page.getByRole('button', { name: 'Restore case' }).click()
    await page
        .getByRole('group', { name: /Tasks trashed separately/ })
        .getByRole('button', { name: 'Restore case' })
        .click()
    await expect(page.getByText('Case restored.')).toBeVisible()
    await page.goto(active)
    await page.getByRole('button', { name: 'Move to trash' }).click()
    await page
        .getByRole('group', { name: /Its active tasks will move/ })
        .getByRole('button', { name: 'Move to trash' })
        .click()
    await expect(page.getByText('Case moved to the trash.')).toBeVisible()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL('/login')
    await login(page, createAccount('admin'), trash)
    await page.getByRole('button', { name: 'Permanently delete' }).click()
    await page
        .getByRole('group', { name: /This cannot be undone/ })
        .getByRole('button', { name: 'Permanently delete' })
        .click()
    await expect(page.getByText('Case permanently deleted.')).toBeVisible()
    expect(readFileSync(target)).toEqual(sample.buffer)
})

test('filters the complete case list, paginates locally and exports localized spreadsheet-safe CSV', async ({
    page,
    createAccount,
}) => {
    const actor = createAccount('ordinary')
    actor.createCaseList()
    await login(page, actor, '/app/cases')
    await page.locator('#case-search').fill(actor.scope + '-n-')
    await page.getByLabel('Initial order').selectOption({ label: 'Code' })
    await page
        .getByRole('combobox', { name: 'Case type', exact: true })
        .selectOption({ label: actor.scope + '-n-list-type' })
    await page.getByRole('button', { name: 'Apply filters' }).click()
    await expect(page.locator('tbody tr')).toHaveCount(10)
    await page.getByRole('button', { name: 'Next page' }).click()
    await expect(page.locator('tbody tr')).toHaveCount(1)
    await expect(page.locator('tbody')).toContainText(
        '=' + actor.scope + '-n-formula',
    )
    await page.getByLabel('Language').selectOption('es')
    await expect(
        page.getByRole('heading', { name: 'Expedientes', exact: true }),
    ).toBeVisible()
    const started = page.waitForEvent('download')
    await page
        .getByRole('button', { name: 'Exportar expedientes filtrados a CSV' })
        .click()
    const download = await started
    expect(download.suggestedFilename()).toBe('expedflow-cases.csv')
    const path = await download.path()
    expect(path).toBeTruthy()
    const csv = readFileSync(path ?? '', 'utf8')
    expect(csv).toContain('"Código","Nombre"')
    expect(csv).toContain(`"'${'=' + actor.scope}-n-formula"`)
    expect(csv.split('\r\n').filter(Boolean)).toHaveLength(12)
    await page.getByLabel('Idioma').selectOption('ca')
    await expect(
        page.getByRole('heading', { name: 'Expedients', exact: true }),
    ).toBeVisible()
})

test('protects deep links and clears access when a real session expires', async ({
    page,
    createAccount,
}) => {
    const unprivileged = createAccount()
    const response = await page.goto('/app/cases/1/edit')
    expect(response?.status()).toBe(200)
    await expect(page).toHaveURL('/login?return=/app/cases/1/edit')
    await submitLogin(page, unprivileged)
    await expect(page).toHaveURL('/app/cases/1/edit')
    await expect(page.getByRole('alert')).toContainText(
        'You do not have permission',
    )
    await expect(
        page.getByRole('link', { name: 'Cases', exact: true }),
    ).toHaveCount(0)
    expect(
        (
            await page.request.get('/api/v1/expedients/1', {
                headers: { Accept: 'application/json', Referer: page.url() },
            })
        ).status(),
    ).toBe(403)
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL('/login')
    const creator = createAccount('case-creator')
    await login(page, creator)
    const navigation = page.getByRole('navigation', { name: 'Main navigation' })
    await expect(
        navigation.getByRole('link', { name: 'Cases', exact: true }),
    ).toHaveCount(0)
    await navigation
        .getByRole('link', { name: 'New case', exact: true })
        .click()
    await expect(
        page.getByRole('heading', { name: 'New case', exact: true }),
    ).toBeVisible()
    creator.expire()
    await page.reload()
    await expect(page).toHaveURL('/login?return=/app/cases/new')
    await expect(
        page.getByRole('heading', { name: 'New case', exact: true }),
    ).toHaveCount(0)
    const missing = await page.goto('/app/cases/not-an-id')
    expect(missing?.status()).toBe(404)
})
