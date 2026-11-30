import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../resources/js/spa/api'
import { messages } from '../resources/js/spa/messages'
import { createSession, sessionKey } from '../resources/js/spa/session'
import CatalogPage from '../resources/js/spa/cases/CatalogPage.vue'
import { casesMessages } from '../resources/js/spa/cases/messages'
import { casesApiKey } from '../resources/js/spa/cases/scope'
import {
    createCasesApi,
    type CaseEndpoint,
    type CaseRequestOptions,
} from '../resources/js/spa/cases/requests'
import type { Decoder } from '../resources/js/spa/cases/decoders'
import type { Catalog } from '../resources/js/spa/cases/contracts'

const saved = { id: 9, name: 'Office', created_at: null, updated_at: null }

async function setup(
    catalog: Catalog,
    permissions: string[],
    respond: (
        options: CaseRequestOptions<unknown>,
        path: CaseEndpoint,
    ) => unknown,
) {
    let identity = {
        id: 1,
        active: true,
        locale: 'en' as const,
        name: 'Tester',
        email: 'test@example.test',
        permissions,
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
            const value = decode(await respond(options, path))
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
    const wrapper = mount(CatalogPage, {
        props: { catalog },
        global: {
            plugins: [i18n],
            provide: {
                [sessionKey as symbol]: session,
                [casesApiKey as symbol]: api,
            },
        },
    })
    await flushPromises()
    return {
        wrapper,
        calls,
        async changeIdentity(id: number, grants: string[]) {
            identity = { ...identity, id, permissions: grants }
            await session.resolve(true)
            await flushPromises()
        },
    }
}

describe('Phase N catalogs', () => {
    it('allows independent view and manage grants', async () => {
        const view = await setup('clients', ['clients.view'], () => ({
            data: [saved],
        }))
        expect(view.wrapper.text()).toContain('Office')
        expect(view.wrapper.find('button.btn-primary').exists()).toBe(false)
        view.wrapper.unmount()

        const manage = await setup('clients', ['clients.manage'], () => ({
            data: saved,
        }))
        expect(manage.calls).toHaveLength(0)
        await manage.wrapper.get('button.btn-primary').trigger('click')
        await manage.wrapper.get('#catalog-name').setValue('  Office  ')
        await manage.wrapper.get('form.card').trigger('submit')
        await flushPromises()
        expect(manage.calls).toMatchObject([
            {
                path: '/clients',
                options: { method: 'POST', body: { name: 'Office' } },
            },
        ])
        expect(manage.wrapper.text()).toContain('Changes saved.')
        manage.wrapper.unmount()
    })

    it('exports the explicit type columns from the full filtered table and disables export while reloading', async () => {
        const records = Array.from({ length: 12 }, (_, index) => ({
            id: index + 1,
            name: index === 0 ? '=Perill' : `Àrea ${index}`,
            code: String(index).padStart(2, '0'),
            private: 'hidden',
        }))
        let finish: (value: unknown) => void = vi.fn()
        const pending = new Promise((resolve) => {
            finish = resolve
        })
        const create = vi.fn<(blob: Blob) => string>(() => 'blob:test')
        const revoke = vi.fn()
        const NativeUrl = URL
        vi.stubGlobal(
            'URL',
            class extends NativeUrl {
                static createObjectURL = create
                static revokeObjectURL = revoke
            },
        )
        const click = vi
            .spyOn(HTMLAnchorElement.prototype, 'click')
            .mockImplementation(() => {})
        const { wrapper, calls } = await setup(
            'types',
            ['expedient-types.view'],
            (options) =>
                options.query?.has('q') ? pending : { data: records },
        )
        try {
            await wrapper.get('nav button:last-child').trigger('click')
            expect(wrapper.findAll('tbody tr')).toHaveLength(2)
            const button = wrapper
                .findAll('button')
                .find((entry) => entry.text().includes('CSV'))!
            await button.trigger('click')
            const [blob] = create.mock.calls[0]!
            const reader = new FileReader()
            const file = await new Promise<ArrayBuffer>((resolve, reject) => {
                reader.onload = () => {
                    if (reader.result instanceof ArrayBuffer)
                        resolve(reader.result)
                    else reject(new Error('Expected CSV bytes'))
                }
                reader.onerror = () => reject(reader.error)
                reader.readAsArrayBuffer(blob)
            })
            const bytes = new Uint8Array(file)
            expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
            const csv = new TextDecoder().decode(bytes)
            expect(csv).toMatch(/^"Name","Code"\r\n"'=Perill","00"/)
            expect(csv.trimEnd().split('\r\n')).toHaveLength(13)
            expect(csv).not.toContain('hidden')
            expect(click.mock.contexts[0]).toMatchObject({
                download: 'expedflow-case-types.csv',
                isConnected: false,
            })
            expect(revoke).toHaveBeenCalledWith('blob:test')
            await wrapper.get('#catalog-search').setValue('%_!')
            await wrapper.get('form').trigger('submit')
            expect(button.attributes('disabled')).toBeDefined()
            expect(wrapper.findAll('tbody tr')).toHaveLength(0)
            expect(calls.at(-1)?.options.query?.get('q')).toBe('%_!')
            await button.trigger('click')
            expect(create).toHaveBeenCalledTimes(1)
            finish({ data: [] })
            await flushPromises()
            expect(button.attributes('disabled')).toBeDefined()
        } finally {
            wrapper.unmount()
            click.mockRestore()
            vi.unstubAllGlobals()
        }
    })

    it('preserves leading zeros and makes type codes immutable on edit', async () => {
        const row = { id: 6, name: 'General', code: '00' }
        const { wrapper, calls } = await setup(
            'types',
            ['expedient-types.view', 'expedient-types.manage'],
            (options) => ({ data: options.method === 'GET' ? [row] : row }),
        )
        expect(wrapper.text()).toContain('00')
        await wrapper.get('button[aria-label="Edit General"]').trigger('click')
        expect(wrapper.get('#catalog-code').attributes()).toHaveProperty(
            'readonly',
        )
        await wrapper.get('#catalog-name').setValue('New name')
        await wrapper.get('form.card').trigger('submit')
        await flushPromises()
        expect(calls[1]).toMatchObject({
            path: '/expedient-types/6',
            options: { body: { name: 'New name' } },
        })
        expect(calls[1].options.body).not.toHaveProperty('code')
        expect(calls[2].options.method).toBe('GET')
        wrapper.unmount()
    })

    it('confirms tag deletion and shows a non-color-only swatch', async () => {
        const row = { ...saved, color: '#123ABC' }
        const { wrapper, calls } = await setup(
            'tags',
            ['tags.view', 'tags.manage'],
            (options) =>
                options.method === 'GET'
                    ? { data: [row] }
                    : { code: 'tag_deleted', message: 'Deleted' },
        )
        expect(wrapper.text()).toContain('#123ABC')
        expect(wrapper.find('span[aria-hidden="true"]').exists()).toBe(true)
        await wrapper.get('button[aria-label="Delete Office"]').trigger('click')
        expect(wrapper.text()).toContain('active and trashed cases')
        expect(calls).toHaveLength(1)
        await wrapper
            .get('div[role="group"] button.btn-danger')
            .trigger('click')
        await flushPromises()
        expect(calls[1].options.method).toBe('DELETE')
        wrapper.unmount()
    })

    it('preserves input after a conflict and never retries the write', async () => {
        const { wrapper, calls } = await setup(
            'clients',
            ['clients.view', 'clients.manage'],
            (options) => {
                if (options.method === 'GET') return { data: [] }
                throw new ApiError('conflict', 409, 'client_name_conflict')
            },
        )
        expect(wrapper.text()).toContain('No records found.')
        await wrapper.get('button.btn-primary').trigger('click')
        await wrapper.get('form.card').trigger('submit')
        expect(wrapper.text()).toContain('between 1 and 255')
        expect(calls).toHaveLength(1)
        await wrapper.get('#catalog-name').setValue('Office')
        await wrapper.get('form.card').trigger('submit')
        await flushPromises()
        expect(wrapper.text()).toContain(
            'A client with that name already exists.',
        )
        expect(
            wrapper.get<HTMLInputElement>('#catalog-name').element.value,
        ).toBe('Office')
        expect(calls).toHaveLength(2)
        wrapper.unmount()
    })

    it('ignores a late response after account access changes', async () => {
        let finish: (data: unknown) => void = vi.fn()
        const response = new Promise((resolve) => {
            finish = resolve
        })
        const { wrapper, calls, changeIdentity } = await setup(
            'clients',
            ['clients.view'],
            () => response,
        )
        expect(wrapper.text()).toContain('Loading')
        await changeIdentity(2, ['clients.manage'])
        expect(calls[0].options.signal?.aborted).toBe(true)
        finish({ data: [saved] })
        await flushPromises()
        expect(wrapper.text()).not.toContain('Office')
        expect(calls).toHaveLength(1)
        wrapper.unmount()
    })
})
