import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { expect, it, vi } from 'vitest'
import { apiKey } from '../resources/js/spa/api'
import { messages } from '../resources/js/spa/messages'
import { createSession, sessionKey } from '../resources/js/spa/session'
import { allowed } from '../resources/js/spa/administration/routes'
import PermissionEditor from '../resources/js/spa/administration/PermissionEditor.vue'
import RoleMembership from '../resources/js/spa/administration/RoleMembership.vue'

const grants = [
    {
        key: 'roles.assign',
        group: 'roles',
        label: 'Assign roles',
        description: 'Restricted capability',
        restricted: true,
    },
    {
        key: 'statuses.view',
        group: 'statuses',
        label: 'View statuses',
        description: 'Delegable capability',
        restricted: false,
    },
]
const i18n = () => createI18n({ legacy: false, locale: 'en', messages })

it.each([true, false])(
    'locks restricted catalog grants for administrator=%s',
    async (administrator) => {
        const wrapper = mount(PermissionEditor, {
            props: {
                permissions: grants,
                administrator,
                modelValue: ['statuses.view'],
            },
            global: { plugins: [i18n()] },
        })
        const [restricted, ordinary] = wrapper.findAll('input')
        if (!restricted || !ordinary)
            throw new Error('Permission controls missing')
        expect(restricted.element.disabled).toBe(true)
        expect(restricted.element.checked).toBe(administrator)
        expect(wrapper.text()).toContain('Delegable capability')
        await ordinary.setValue(false)
        expect(wrapper.emitted('update:modelValue')).toEqual([[[]]])
    },
)

it('reads permitted membership without fetching unavailable role options', async () => {
    const me = vi
        .fn()
        .mockResolvedValue({
            id: 1,
            name: 'Fixture',
            email: 'fixture@example.test',
            active: true,
            locale: 'en',
            permissions: ['roles.assign'],
        })
    const api = {
        me,
        login: vi.fn(),
        logout: vi.fn(),
        updateLocale: vi.fn(),
        roles: vi.fn(),
        userAuthorization: vi
            .fn()
            .mockResolvedValue({
                roles: [{ id: 3, name: 'Existing' }],
                permissions: ['statuses.view'],
            }),
    }
    const session = createSession(api, vi.fn())
    await session.resolve()
    const wrapper = mount(RoleMembership, {
        props: { accountId: 5 },
        global: {
            plugins: [i18n()],
            provide: { [sessionKey]: session, [apiKey]: api },
        },
    })
    await flushPromises()
    expect(allowed(['roles.manage', 'roles.assign'], session.can, true)).toBe(
        true,
    )
    expect(api.roles).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Existing')
    expect(wrapper.text()).toContain('Editing requires access')
    expect(wrapper.find('input').exists()).toBe(false)
})
