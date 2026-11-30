import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { expect, it, vi } from 'vitest'
import { ApiError } from '../resources/js/spa/api'
import { messages } from '../resources/js/spa/messages'
import { createSession, sessionKey } from '../resources/js/spa/session'
import OrderedCatalog from '../resources/js/spa/administration/OrderedCatalog.vue'

const first = { id: 1, name: 'First', position: 0 }
const second = { id: 2, name: 'Second', position: 1 }

async function fixture(canManage: boolean) {
    const me = vi
        .fn()
        .mockResolvedValue({
            id: 1,
            name: 'Fixture',
            email: 'fixture@example.test',
            active: true,
            locale: 'en',
            permissions: [],
        })
    const session = createSession(
        { me, login: vi.fn(), logout: vi.fn(), updateLocale: vi.fn() },
        vi.fn(),
    )
    await session.resolve()
    const reorder = vi
        .fn()
        .mockRejectedValue(
            new ApiError('conflict', 409, 'order_membership_conflict'),
        )
    const load = vi.fn().mockResolvedValue([first, second])
    const wrapper = mount(OrderedCatalog, {
        props: {
            canManage,
            title: 'statusCatalog',
            createLabel: 'createStatus',
            deletePrompt: 'confirmStatusDelete',
            load,
            detail: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            remove: vi.fn(),
            reorder,
        },
        global: {
            plugins: [createI18n({ legacy: false, locale: 'en', messages })],
            provide: { [sessionKey]: session },
        },
    })
    await flushPromises()
    return { wrapper, load, reorder }
}

it('saves the complete proposed order and refreshes explicitly after a stale list', async () => {
    const { wrapper, load, reorder } = await fixture(true)
    await wrapper.get('button[aria-label="Move First down"]').trigger('click')
    expect(wrapper.text()).toContain('Order changes are pending.')
    expect(reorder).not.toHaveBeenCalled()
    const click = async (text: string) => {
        const button = wrapper
            .findAll('button')
            .find((entry) => entry.text() === text)
        if (!button) throw new Error('Button unavailable')
        await button.trigger('click')
        await flushPromises()
    }
    await click('Save order')
    expect(reorder).toHaveBeenCalledWith([2, 1])
    expect(wrapper.text()).toContain('The catalog changed')
    expect(load).toHaveBeenCalledOnce()
    await click('Refresh records')
    expect(load).toHaveBeenCalledTimes(2)
    expect(reorder).toHaveBeenCalledOnce()
    expect(
        wrapper.findAll('li').map((item) => item.find('.btn-link').text()),
    ).toEqual(['First', 'Second'])
})

it('displays the canonical order without exposing management controls to readers', async () => {
    const { wrapper } = await fixture(false)
    expect(wrapper.text()).toContain('First')
    expect(wrapper.text()).not.toContain('Create status')
    expect(wrapper.find('button[aria-label="Move First down"]').exists()).toBe(
        false,
    )
})
