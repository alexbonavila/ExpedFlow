import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, type Component } from 'vue'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../resources/js/spa/api'
import CaseDetailPage from '../resources/js/spa/cases/CaseDetailPage.vue'
import CaseFormPage from '../resources/js/spa/cases/CaseFormPage.vue'
import {
    draftFrom,
    updatePayload,
    validateDraft,
} from '../resources/js/spa/cases/case-form'
import CaseListPage from '../resources/js/spa/cases/CaseListPage.vue'
import IncidentPage from '../resources/js/spa/cases/IncidentPage.vue'
import { buildCaseCsv } from '../resources/js/spa/cases/csv'
import {
    caseRouteNames,
    caseRoutes,
    type CaseRecord,
} from '../resources/js/spa/cases/contracts'
import type { Decoder } from '../resources/js/spa/cases/decoders'
import { casesMessages } from '../resources/js/spa/cases/messages'
import {
    createCasesApi,
    type CaseEndpoint,
    type CaseRequestOptions,
} from '../resources/js/spa/cases/requests'
import { casesApiKey } from '../resources/js/spa/cases/scope'
import {
    casesWorkspaceKey,
    createCasesWorkspace,
} from '../resources/js/spa/cases/workspace'
import { messages } from '../resources/js/spa/messages'
import { createSession, sessionKey } from '../resources/js/spa/session'

function entry(id: number, data: Partial<CaseRecord> = {}): CaseRecord {
    return {
        id,
        code: `2026${String(id).padStart(3, '0')}05`,
        name: `Case ${id}`,
        description: null,
        represented_client_id: null,
        represented_client: null,
        expedient_type_id: 2,
        requester_client_id: 3,
        status_id: 4,
        type: { id: 2, name: 'Type summary', code: '05' },
        requester: { id: 3, name: 'Requester summary' },
        status: { id: 4, name: 'Status summary', position: 0 },
        column_position: 0,
        column_version: 1,
        created_at: '2026-11-30T08:00:00Z',
        updated_at: null,
        ...data,
    }
}

class StorageHttpOutcome {
    constructor(
        readonly body: unknown,
        readonly status: 409 | 503,
    ) {}
}

async function setup(
    grants: string[],
    respond: (
        path: CaseEndpoint,
        options: CaseRequestOptions<unknown>,
    ) => unknown,
) {
    let identity = {
        id: 1,
        active: true,
        locale: 'en' as const,
        name: 'Tester',
        email: 'test@example.test',
        permissions: grants,
    }
    const session = createSession(
        {
            me: async () => identity,
            login: async () => identity,
            logout: async () => 'logged_out',
            updateLocale: async () => identity,
        },
        () => {},
    )
    await session.resolve()
    const workspace = createCasesWorkspace(session)
    const calls: {
        path: CaseEndpoint
        options: CaseRequestOptions<unknown>
    }[] = []
    const api = createCasesApi(
        async <T>(
            path: CaseEndpoint,
            options: CaseRequestOptions<T>,
            decode: Decoder<T>,
        ) => {
            calls.push({ path, options })
            const response = await respond(path, options)
            const value =
                response instanceof StorageHttpOutcome
                    ? options.decodeError?.(response.body, response.status)
                    : decode(response)
            if (value === undefined) throw new ApiError('malformed')
            return value
        },
    )
    const i18n = createI18n({
        legacy: false,
        locale: 'en',
        messages: {
            en: { ...messages.en, ...casesMessages.en },
            ca: { ...messages.ca, ...casesMessages.ca },
            es: { ...messages.es, ...casesMessages.es },
        },
    })
    const empty = defineComponent({ template: '<div />' })
    const router = createRouter({
        history: createMemoryHistory(),
        routes: Object.keys(caseRoutes).map((route) => {
            const key = route as keyof typeof caseRoutes
            return {
                path: caseRoutes[key],
                name: caseRouteNames[key],
                component: empty,
            }
        }),
    })
    await router.push({ name: caseRouteNames.cases })
    const global = {
        plugins: [i18n, router],
        provide: {
            [sessionKey as symbol]: session,
            [casesApiKey as symbol]: api,
            [casesWorkspaceKey as symbol]: workspace,
        },
    }
    return {
        calls,
        global,
        session,
        workspace,
        router,
        async changeIdentity(id: number, permissions: string[]) {
            identity = { ...identity, id, permissions }
            await session.resolve(true)
            await flushPromises()
        },
        async open(component: Component, props: Record<string, unknown> = {}) {
            const wrapper = mount(component, { global, props })
            await flushPromises()
            return wrapper
        },
    }
}

describe('Phase N active case views', () => {
    it('uses authorized summaries and paginates the complete server result locally', async () => {
        const { calls, open } = await setup(['expedients.view'], () => ({
            data: Array.from({ length: 11 }, (_, index) => entry(index + 1)),
        }))
        const wrapper = await open(CaseListPage)
        expect(wrapper.findAll('tbody tr')).toHaveLength(10)
        expect(wrapper.text()).toContain('Requester summary')
        expect(wrapper.text()).toContain(
            'Some filters require additional catalog access.',
        )
        expect(wrapper.find('#case-tags-filter').exists()).toBe(false)
        expect(calls.map(({ path }) => path)).toEqual(['/expedients'])
        await wrapper.get('nav button:last-child').trigger('click')
        expect(wrapper.findAll('tbody tr')).toHaveLength(1)
        expect(wrapper.text()).toContain('Case 11')
        expect(calls).toHaveLength(1)
        wrapper.unmount()
    })

    it('sorts and searches the complete applied result, then disables export for an empty local result', async () => {
        const { calls, open } = await setup(['expedients.view'], () => ({
            data: Array.from({ length: 13 }, (_, index) =>
                entry(index + 1, {
                    name: index === 12 ? 'Àltima' : 'Ordinary ' + index,
                }),
            ),
        }))
        const wrapper = await open(CaseListPage)
        await wrapper
            .get('button[aria-label="Sort Name ascending"]')
            .trigger('click')
        expect(wrapper.get('th[aria-sort="ascending"]').text()).toContain(
            'Name',
        )
        expect(wrapper.get('tbody tr').text()).toContain('Àltima')
        await wrapper
            .get('input[type="search"]:not(#case-search)')
            .setValue('altima')
        expect(wrapper.findAll('tbody tr')).toHaveLength(1)
        expect(wrapper.get('tbody').text()).toContain('Àltima')
        await wrapper
            .get('input[type="search"]:not(#case-search)')
            .setValue('unmatched')
        expect(wrapper.get('tbody').text()).toBe('')
        expect(wrapper.get('button[disabled]').text()).toContain('CSV')
        expect(calls).toHaveLength(1)
        wrapper.unmount()
    })

    it('retains applied filters across navigation for the same account and clears them when the account changes', async () => {
        const { calls, open, changeIdentity } = await setup(
            ['expedients.view', 'tags.view'],
            (path) => ({
                data:
                    path === '/expedients'
                        ? [entry(1, { tags: [] })]
                        : [
                              {
                                  id: 5,
                                  name: 'Tag',
                                  color: '#244466',
                                  created_at: null,
                                  updated_at: null,
                              },
                          ],
            }),
        )
        const first = await open(CaseListPage)
        await first.get('#case-search').setValue('%_ À')
        await first.get('#case-tags-filter').setValue(['5'])
        await first.get('form').trigger('submit')
        await flushPromises()
        const lastList = () =>
            calls.filter(({ path }) => path === '/expedients').at(-1)
        expect(lastList()?.options.query?.get('q')).toBe('%_ À')
        expect(lastList()?.options.query?.getAll('tag_ids[]')).toEqual(['5'])
        expect(lastList()?.options.query?.get('include')).toBe('tags')
        first.unmount()
        const second = await open(CaseListPage)
        expect(second.get<HTMLInputElement>('#case-search').element.value).toBe(
            '%_ À',
        )
        await changeIdentity(2, ['expedients.view'])
        expect(second.get<HTMLInputElement>('#case-search').element.value).toBe(
            '',
        )
        expect(lastList()?.options.query?.has('tag_ids[]')).toBe(false)
        expect(lastList()?.options.query?.has('include')).toBe(false)
        second.unmount()
    })

    it('renders description as text and replaces a stale detail with scoped lookup feedback', async () => {
        let finish: (value: unknown) => void = vi.fn()
        const late = new Promise((resolve) => {
            finish = resolve
        })
        const { open, calls } = await setup(['expedients.view'], (path) => {
            if (path === '/expedients/1') return late
            if (path === '/expedients/2')
                return {
                    data: entry(2, {
                        description: '<strong>Plain text</strong>',
                    }),
                }
            throw new ApiError('notFound', 404)
        })
        const wrapper = await open(CaseDetailPage, { id: '1' })
        await wrapper.setProps({ id: '2' })
        await flushPromises()
        expect(calls[0].options.signal?.aborted).toBe(true)
        expect(wrapper.text()).toContain('<strong>Plain text</strong>')
        expect(wrapper.find('strong').exists()).toBe(false)
        finish({ data: entry(1) })
        await flushPromises()
        expect(wrapper.text()).not.toContain('Case 1')
        await wrapper.setProps({ id: '3' })
        await flushPromises()
        expect(wrapper.text()).toContain('Page not found')
        expect(wrapper.text()).not.toContain('Case 2')
        wrapper.unmount()
    })

    it('drops a protected detail on a real-shaped 403 and does not retry until requested', async () => {
        const { open, calls } = await setup(['expedients.view'], (path) => {
            if (path === '/expedients/1') return { data: entry(1) }
            throw new ApiError('forbidden', 403)
        })
        const wrapper = await open(CaseDetailPage, { id: '1' })
        await wrapper.setProps({ id: '2' })
        await flushPromises()
        expect(wrapper.text()).not.toContain('Requester summary')
        expect(wrapper.text()).toContain('You do not have permission')
        expect(calls).toHaveLength(2)
        wrapper.unmount()
    })
})

const createGrants = [
    'expedients.create',
    'clients.view',
    'expedient-types.view',
    'statuses.view',
]
const copyGrants = [
    ...createGrants,
    'expedients.view',
    'task-templates.view',
    'tasks.create',
]
const storageFailure = {
    status: 'failed',
    code: 'storage_unavailable',
    message: 'Storage unavailable.',
    incident_id: 7,
}

function options(path: CaseEndpoint) {
    if (path === '/expedient-types')
        return {
            data: [
                { id: 2, name: 'Type', code: '05' },
                { id: 6, name: 'Other', code: '06' },
            ],
        }
    if (path === '/clients')
        return {
            data: [3, 5].map((id) => ({
                id,
                name: `Client ${id}`,
                created_at: null,
                updated_at: null,
            })),
        }
    if (path === '/statuses')
        return { data: [{ id: 4, name: 'Status', position: 0 }] }
    return { data: [] }
}

describe('Phase N case editing and membership', () => {
    it('requires explicit statuses, copies an empty template set and preserves a committed creation with failed storage', async () => {
        const { calls, open } = await setup(copyGrants, (path, request) =>
            request.method === 'POST'
                ? { data: entry(1), storage: storageFailure }
                : options(path),
        )
        const wrapper = await open(CaseFormPage)
        await wrapper.get('#case-name').setValue('Case 1')
        await wrapper.get('#case-form-expedient_type_id').setValue('2')
        await wrapper.get('#case-form-requester_client_id').setValue('3')
        await wrapper.get('form').trigger('submit')
        expect(wrapper.get('#case-form-status_id-error').text()).toContain(
            'Select a value',
        )
        expect(calls.every(({ options }) => options.method === 'GET')).toBe(
            true,
        )
        await wrapper.get('#case-form-status_id').setValue('4')
        await wrapper.get('#case-copy-template').setValue(true)
        await flushPromises()
        expect(wrapper.text()).toContain('currently has no task templates')
        await wrapper.get('form').trigger('submit')
        expect(wrapper.get('#case-template-status-error').text()).toContain(
            'Select a value',
        )
        await wrapper.get('#case-template-status').setValue('4')
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(
            calls.filter(({ options }) => options.method === 'POST'),
        ).toMatchObject([
            {
                path: '/expedients',
                options: {
                    body: {
                        copy_template: true,
                        template_status_id: 4,
                        status_id: 4,
                    },
                },
            },
        ])
        expect(wrapper.text()).toContain('Case created · 202600105')
        expect(wrapper.text()).toContain('The case was saved.')
        expect(wrapper.find('a[href^="/app/incidents"]').exists()).toBe(false)
        expect(wrapper.find('form').exists()).toBe(false)
        wrapper.unmount()
    })

    it('blocks duplicate unconfirmed saves and preserves input after a lost response', async () => {
        let fail: (error: unknown) => void = vi.fn()
        const pending = new Promise((_, reject) => {
            fail = reject
        })
        const { open, calls } = await setup(createGrants, (path, request) =>
            request.method === 'POST' ? pending : options(path),
        )
        const wrapper = await open(CaseFormPage)
        await wrapper.get('#case-name').setValue('Case draft')
        await wrapper.get('#case-form-expedient_type_id').setValue('2')
        await wrapper.get('#case-form-requester_client_id').setValue('3')
        await wrapper.get('#case-form-status_id').setValue('4')
        await wrapper.get('form').trigger('submit')
        await wrapper.get('form').trigger('submit')
        fail(new ApiError('network'))
        await flushPromises()
        await wrapper.get('form').trigger('submit')
        expect(
            calls.filter(({ options }) => options.method === 'POST'),
        ).toHaveLength(1)
        expect(wrapper.text()).toContain('Creation could have completed')
        expect(wrapper.get<HTMLInputElement>('#case-name').element.value).toBe(
            'Case draft',
        )
        wrapper.unmount()
    })

    it('uses the returned summaries when editing without catalog access and sends only the changed nullable field', async () => {
        const { open, calls } = await setup(
            ['expedients.view', 'expedients.update'],
            (_path, request) => ({
                data: entry(1, {
                    description: request.method === 'GET' ? 'Earlier' : null,
                }),
            }),
        )
        const wrapper = await open(CaseFormPage, { id: '1' })
        expect(wrapper.text()).toContain(
            'Some choices require additional catalog access',
        )
        expect(wrapper.text()).toContain('202600105')
        expect(wrapper.get('#case-form-status_id').text()).toContain(
            'Status summary',
        )
        await wrapper.get('#case-description').setValue('')
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(calls.map(({ path }) => path)).toEqual([
            '/expedients/1',
            '/expedients/1',
        ])
        expect(calls[1].options.body).toMatchObject({ description: null })
        expect(JSON.parse(JSON.stringify(calls[1].options.body))).toEqual({
            description: null,
        })
        expect(wrapper.text()).toContain('Case updated.')
        wrapper.unmount()
    })

    it('checks UTF-8 bytes and distinct clients while preserving omitted fields', () => {
        const existing = entry(8)
        const draft = {
            ...draftFrom(existing),
            description: '🙂'.repeat(16_384),
            represented_client_id: existing.requester_client_id,
        }
        expect(validateDraft(draft, true)).toEqual({
            description: 'descriptionLimit',
            represented_client_id: 'distinctClients',
        })
        expect(updatePayload(draftFrom(existing), existing)).toEqual({})
        expect(
            updatePayload(
                { ...draftFrom(existing), name: 'New name' },
                existing,
            ),
        ).toEqual({ name: 'New name' })
    })

    it('saves tag membership separately and retains selection after a conflict', async () => {
        const tag = {
            id: 5,
            name: 'Selected tag',
            color: '#789ABC',
            created_at: null,
            updated_at: null,
        }
        let denied = true
        const { calls, open } = await setup(
            ['expedients.view', 'tags.view', 'tags.associate'],
            (path, request) => {
                if (path === '/expedients/1')
                    return { data: entry(1, { tags: [tag] }) }
                if (request.method === 'PUT') {
                    if (denied) throw new ApiError('conflict', 409)
                    return { data: { tag_ids: [] } }
                }
                return { data: [tag] }
            },
        )
        const wrapper = await open(CaseDetailPage, { id: '1' })
        await wrapper.get('input[type="checkbox"]').setValue(false)
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(
            wrapper.get<HTMLInputElement>('input[type="checkbox"]').element
                .checked,
        ).toBe(false)
        expect(
            calls.filter(({ options }) => options.method === 'PUT'),
        ).toHaveLength(1)
        denied = false
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(wrapper.text()).toContain('Tag membership saved.')
        expect(calls.at(-1)).toMatchObject({
            path: '/expedients/1/tags',
            options: { body: { tag_ids: [] } },
        })
        expect(wrapper.get('dl').text()).not.toContain('Selected tag')
        wrapper.unmount()
    })
})

describe('Phase N case lifecycle', () => {
    const deleted = { ...entry(1), deleted_at: '2026-11-30T08:05:00Z' }

    it('makes the trash available with restore alone and uses a verified restore outcome', async () => {
        const { open, calls, router } = await setup(
            ['expedients.restore'],
            (path, options) => {
                if (options.method === 'POST') return { data: entry(1) }
                if (path === '/expedients/trash') return { data: [deleted] }
                return { data: deleted }
            },
        )
        const list = await open(CaseListPage, { trashed: true })
        expect(list.text()).toContain('Moved to trash')
        expect(list.get('tbody a').attributes('href')).toBe(
            '/app/cases/trash/1',
        )
        expect(list.find('a[href="/app/cases"]').exists()).toBe(false)
        list.unmount()
        const page = await open(CaseDetailPage, { id: '1', trashed: true })
        expect(page.find('[data-operation="purge"]').exists()).toBe(false)
        await page.get('[data-operation="restore"]').trigger('click')
        expect(page.get('[role="group"]').text()).toContain(
            'Tasks trashed separately will stay in the trash',
        )
        expect(
            calls.filter(({ options }) => options.method === 'POST'),
        ).toHaveLength(0)
        await page.get('[role="group"] .btn-primary').trigger('click')
        await flushPromises()
        expect(calls.at(-1)).toMatchObject({
            path: '/expedients/1/restore',
            options: { method: 'POST' },
        })
        expect(router.currentRoute.value.name).toBe(caseRouteNames.trash)
        page.unmount()
        const refreshed = await open(CaseListPage, { trashed: true })
        expect(refreshed.text()).toContain('Case restored.')
        refreshed.unmount()
    })

    it('requires permanent-delete confirmation on trash and clears the case on authorization failure', async () => {
        const { open, calls } = await setup(
            ['expedients.view', 'expedients.force-delete'],
            (_path, options) => {
                if (options.method === 'POST')
                    throw new ApiError('forbidden', 403)
                return { data: deleted }
            },
        )
        const active = await open(CaseDetailPage, { id: '1' })
        expect(active.find('[data-operation="purge"]').exists()).toBe(false)
        active.unmount()
        const trashed = await open(CaseDetailPage, { id: '1', trashed: true })
        await trashed.get('[data-operation="purge"]').trigger('click')
        expect(trashed.text()).toContain('This cannot be undone')
        expect(trashed.text()).toContain(
            'Storage files and folders will stay in place.',
        )
        await trashed
            .get('[role="group"] .btn-outline-secondary')
            .trigger('click')
        expect(
            calls.filter(({ options }) => options.method === 'POST'),
        ).toHaveLength(0)
        await trashed.get('[data-operation="purge"]').trigger('click')
        await trashed.get('[role="group"] .btn-danger').trigger('click')
        await flushPromises()
        expect(trashed.text()).toContain('You do not have permission')
        expect(trashed.text()).not.toContain('Case 1')
        expect(calls.at(-1)?.path).toBe('/expedients/1/force-delete')
        trashed.unmount()
    })

    it('moves active cases to trash only after confirmation and reports a stale lifecycle 404', async () => {
        const { open, calls } = await setup(
            ['expedients.view', 'expedients.delete'],
            (_path, options) => {
                if (options.method === 'DELETE')
                    throw new ApiError('notFound', 404)
                return { data: entry(1) }
            },
        )
        const page = await open(CaseDetailPage, { id: '1' })
        await page.get('[data-operation="softDelete"]').trigger('click')
        expect(page.text()).toContain(
            'Its active tasks will move to the trash too',
        )
        expect(calls).toHaveLength(1)
        await page.get('[role="group"] .btn-danger').trigger('click')
        await flushPromises()
        expect(calls).toHaveLength(2)
        expect(calls[1].options.method).toBe('DELETE')
        expect(page.text()).toContain(
            'Return to the list to check its current state',
        )
        page.unmount()
    })
})

describe('Phase N storage, incidents and CSV', () => {
    const grants = ['expedients.view', 'case-files.upload']
    const sample = new File(['sample'], 'sample.pdf', {
        type: 'application/pdf',
    })

    it('treats ordinary case reads as unknown and retries failed setup on the existing case', async () => {
        let ready = false
        let unconfirmed = false
        const { open, calls } = await setup(grants, (path) => {
            if (path === '/expedients/1') return { data: entry(1) }
            if (unconfirmed) throw new ApiError('network')
            if (!ready)
                return new StorageHttpOutcome(
                    {
                        ...storageFailure,
                        code: 'storage_busy',
                        message: 'Please wait.',
                    },
                    409,
                )
            return {
                status: 'ready',
                code: 'storage_ready',
                message: 'Ready.',
                incident_id: null,
            }
        })
        const wrapper = await open(CaseDetailPage, { id: '1' })
        expect(wrapper.text()).toContain('Storage status has not been verified')
        await wrapper
            .get('section[aria-label="Case storage"] button')
            .trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('Please wait.')
        expect(wrapper.find('a[href^="/app/incidents"]').exists()).toBe(false)
        expect(calls.map(({ path }) => path)).toEqual([
            '/expedients/1',
            '/expedients/1/storage/retry',
        ])
        ready = true
        await wrapper
            .get('section[aria-label="Case storage"] button')
            .trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('Case storage is ready.')
        unconfirmed = true
        await wrapper
            .get('section[aria-label="Case storage"] button')
            .trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('Storage status has not been verified')
        expect(wrapper.text()).not.toContain('Case storage is ready.')
        wrapper.unmount()
    })

    it('keeps the file selected on duplicate, lost response and 413, then clears on confirmed upload', async () => {
        let response: unknown = new StorageHttpOutcome(
            {
                status: 'failed',
                code: 'upload_name_conflict',
                message: 'Duplicate',
                incident_id: null,
            },
            409,
        )
        const { open, calls } = await setup(grants, (path) => {
            if (path === '/expedients/1') return { data: entry(1) }
            if (response instanceof ApiError) throw response
            return response
        })
        const wrapper = await open(CaseDetailPage, { id: '1' })
        const input = wrapper.get<HTMLInputElement>('input[type="file"]')
        Object.defineProperty(input.element, 'files', { value: [sample] })
        await input.trigger('change')
        const submit = async () => {
            await wrapper.get('form').trigger('submit')
            await flushPromises()
        }
        await submit()
        expect(wrapper.text()).toContain(
            'This does not confirm a previous upload.',
        )
        expect(
            wrapper.get('form button[type="submit"]').attributes('disabled'),
        ).toBeUndefined()
        response = new ApiError('network')
        await submit()
        expect(wrapper.text()).toContain(
            'The upload result could not be verified.',
        )
        expect(
            calls.filter(({ path }) => path === '/expedients/1/uploads'),
        ).toHaveLength(2)
        response = new ApiError('payloadTooLarge', 413)
        await submit()
        expect(wrapper.text()).toContain('Choose a smaller file.')
        response = { code: 'upload_saved', message: 'Saved', case_id: 1 }
        await submit()
        expect(wrapper.text()).toContain('Upload confirmed.')
        expect(
            wrapper.get('form button[type="submit"]').attributes(),
        ).toHaveProperty('disabled')
        expect(calls.at(-1)?.options.multipart?.get('file')).toEqual(sample)
        wrapper.unmount()
    })

    it('uses only documented incident filters and preserves historical values without a case fetch', async () => {
        const row = {
            id: 7,
            case_id: null,
            actor_id: null,
            case_code: '202600105',
            message: 'A safe localized message.',
            created_at: '2026-11-30T08:00:00Z',
            operation: 'samba_upload',
            type: 'storage_unavailable',
        }
        const { open, calls } = await setup(['incidents.view'], (path) => ({
            data: path === '/incidents' ? [row] : row,
        }))
        const list = await open(IncidentPage)
        await list.get('#incident-code').setValue('123')
        await list.get('form').trigger('submit')
        expect(calls).toHaveLength(1)
        expect(list.text()).toContain('Enter a nine-digit case code')
        await list.get('#incident-code').setValue(row.case_code)
        await list.get('#incident-operation').setValue('samba_upload')
        await list.get('#incident-type').setValue('storage_unavailable')
        await list.get('form').trigger('submit')
        await flushPromises()
        expect(Object.fromEntries(calls[1].options.query ?? [])).toEqual({
            case_code: row.case_code,
            operation: 'samba_upload',
            type: 'storage_unavailable',
        })
        expect(list.text()).toContain('A safe localized message.')
        list.unmount()
        const detail = await open(IncidentPage, { id: '7' })
        expect(detail.text()).toContain('Historical case ID')
        expect(detail.find('a[href^="/app/cases"]').exists()).toBe(false)
        expect(calls.map(({ path }) => path)).toEqual([
            '/incidents',
            '/incidents',
            '/incidents/7',
        ])
        detail.unmount()
    })

    it('quotes multiline Unicode and neutralizes formulas in the complete filtered CSV', () => {
        const rows = Array.from({ length: 11 }, (_, index) => entry(index + 1))
        rows[0] = entry(1, {
            name: '\t\u200B=1+1',
            type: { id: 2, code: '05', name: 'Disseny, "près"\nÉquipe' },
            requester: { id: 3, name: ' +1' },
            represented_client: { id: 9, name: '\u0001@SUM(1)' },
            status: { id: 4, position: 0, name: '-test' },
        })
        const csv = buildCaseCsv(rows, (column) => column)
        expect(csv).toContain(
            '"\'\t\u200B=1+1","Disseny, ""près""\nÉquipe","\' +1","\'\u0001@SUM(1)","\'-test"',
        )
        expect(csv).toContain('"202601105","Case 11"')
        expect(csv).toContain('"2026-11-30T08:00:00Z"')
        expect(
            csv.startsWith(
                '"code","name","type","requester","represented","status","created","updated"\r\n',
            ),
        ).toBe(true)
    })
})
