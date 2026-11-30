import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, type Component } from 'vue'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../resources/js/spa/api'
import CaseDetailPage from '../resources/js/spa/cases/CaseDetailPage.vue'
import CaseListPage from '../resources/js/spa/cases/CaseListPage.vue'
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
            const value = decode(await respond(path, options))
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
