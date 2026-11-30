import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import { ApiError } from '../resources/js/spa/api'
import PasswordEditor from '../resources/js/spa/administration/PasswordEditor.vue'
import UserEditor from '../resources/js/spa/administration/UserEditor.vue'
import { messages } from '../resources/js/spa/messages'

const plugins = [createI18n({ legacy: false, locale: 'en', messages })]
const user = {
    id: 41,
    name: 'Original',
    email: 'original@example.test',
    locale: 'en' as const,
    active: true,
}

it('sends only changed profile fields and preserves the edit on email conflict', async () => {
    const wrapper = mount(UserEditor, {
        props: { user, busy: false, disabled: false },
        global: { plugins },
    })
    await wrapper.get('input').setValue('Changed name')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('update')).toEqual([[{ name: 'Changed name' }]])
    await wrapper.setProps({
        failure: new ApiError('conflict', 409, 'email_conflict'),
    })
    expect(wrapper.get('input').element.value).toBe('Changed name')
    await wrapper.setProps({ busy: true })
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('update')).toHaveLength(1)
})

it('links password validation errors and clears credentials immediately after submission', async () => {
    const wrapper = mount(PasswordEditor, {
        props: { busy: false, disabled: false },
        global: { plugins },
    })
    const [password, confirmation] = wrapper.findAll('input')
    if (!password || !confirmation) throw new Error('Password controls missing')
    await password.setValue('synthetic-unit-passphrase')
    await confirmation.setValue('different-unit-passphrase')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('save')).toBeUndefined()
    expect(confirmation.attributes('aria-describedby')).toBeTruthy()
    await confirmation.setValue('synthetic-unit-passphrase')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('save')).toHaveLength(1)
    expect(password.element.value).toBe('')
    expect(confirmation.element.value).toBe('')
})
