import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { expect, it, vi } from 'vitest'
import { apiKey } from '../resources/js/spa/api'
import { messages } from '../resources/js/spa/messages'
import { createSession, sessionKey } from '../resources/js/spa/session'
import TemplatesPage from '../resources/js/spa/administration/TemplatesPage.vue'
import type { TemplateRecord } from '../resources/js/spa/administration/transport'

const first = { id: 12, name: 'First type', code: '01' }
const second = { id: 13, name: 'Second type', code: '02' }
const template = {
    id: 23,
    expedient_type_id: 12,
    name: 'Scoped template',
    description: 'Text',
    position: 1,
    created_at: null,
    updated_at: null,
}

async function fixture(permissions: string[]) {
    const api = {
        me: vi
            .fn()
            .mockResolvedValue({
                id: 1,
                name: 'Fixture',
                email: 'fixture@example.test',
                active: true,
                locale: 'en',
                permissions,
            }),
        login: vi.fn(),
        logout: vi.fn(),
        updateLocale: vi.fn(),
        caseTypes: vi.fn().mockResolvedValue([first, second]),
        templates: vi
            .fn<
                (id: number, signal: AbortSignal) => Promise<TemplateRecord[]>
            >()
            .mockResolvedValue([]),
        template: vi.fn().mockResolvedValue(template),
        checklist: vi.fn().mockResolvedValue([]),
        createTemplate: vi.fn().mockResolvedValue(template),
        updateTemplate: vi
            .fn()
            .mockResolvedValue({ ...template, description: null }),
    }
    const session = createSession(api, vi.fn())
    await session.resolve()
    const wrapper = mount(TemplatesPage, {
        global: {
            plugins: [createI18n({ legacy: false, locale: 'en', messages })],
            provide: { [apiKey]: api, [sessionKey]: session },
        },
    })
    await flushPromises()
    async function click(label: string) {
        const button = wrapper
            .findAll('button')
            .find((entry) => entry.text() === label)
        if (!button) throw new Error('Template control unavailable')
        await button.trigger('click')
        await flushPromises()
    }
    const choose = async (index: number) => {
        const select = wrapper.get('select')
        select.element.selectedIndex = index
        await select.trigger('change')
        await flushPromises()
    }
    return { api, wrapper, click, choose }
}

it('aborts a previous parent read and prevents stale items from appearing', async () => {
    const { api, wrapper, choose } = await fixture([
        'expedient-types.view',
        'task-templates.view',
    ])
    let complete!: (rows: TemplateRecord[]) => void
    api.templates.mockReturnValueOnce(
        new Promise((resolve) => {
            complete = resolve
        }),
    )
    await choose(1)
    await choose(2)
    complete([template])
    await flushPromises()
    expect(api.templates.mock.calls[0]?.[1].aborted).toBe(true)
    expect(wrapper.text()).not.toContain(template.name)
    expect(wrapper.text()).not.toContain('Create template')
})

it('creates a template with write permission without requesting protected template reads', async () => {
    const { api, wrapper, click, choose } = await fixture([
        'expedient-types.view',
        'task-templates.manage',
    ])
    await choose(1)
    await click('Create template')
    await wrapper.get('input').setValue('New blueprint')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.createTemplate).toHaveBeenCalledWith(first.id, {
        name: 'New blueprint',
        description: undefined,
    })
    expect(api.templates).not.toHaveBeenCalled()
    expect(api.template).not.toHaveBeenCalled()
})

it('loads a checklist under the confirmed template and sends explicit null when clearing its description', async () => {
    const { api, wrapper, click, choose } = await fixture([
        'expedient-types.view',
        'task-templates.view',
        'task-templates.manage',
    ])
    api.templates.mockResolvedValue([template])
    await choose(1)
    await click(template.name)
    expect(api.checklist).toHaveBeenCalledWith(
        first.id,
        template.id,
        expect.any(AbortSignal),
    )
    await click('Edit')
    await wrapper.get('textarea').setValue('')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.updateTemplate).toHaveBeenCalledWith(first.id, template.id, {
        name: template.name,
        description: null,
    })
})
