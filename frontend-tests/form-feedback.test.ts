import { mount } from '@vue/test-utils'
import { h } from 'vue'
import { expect, test } from 'vitest'
import FeedbackPanel from '../resources/js/spa/FeedbackPanel.vue'
import FormField from '../resources/js/spa/FormField.vue'
import SubmitButton from '../resources/js/spa/SubmitButton.vue'

test('associates the label and the conditional error with the field', async () => {
    const field = mount(FormField, {
        props: { label: 'Correu electrònic' },
        slots: {
            default: ({ attributes }) =>
                h('input', { ...attributes, type: 'email' }),
        },
    })

    const input = field.get('input')
    expect(field.get('label').attributes('for')).toBe(input.attributes('id'))
    expect(input.attributes('aria-describedby')).toBeUndefined()

    await field.setProps({ error: 'Introdueix una adreça vàlida.' })
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe(
        field.get('p').attributes('id'),
    )
    expect(field.get('p').text()).toBe('Introdueix una adreça vàlida.')

    await field.setProps({ error: undefined })
    expect(input.attributes('aria-invalid')).toBeUndefined()
    expect(input.attributes('aria-describedby')).toBeUndefined()
})

test('uses the appropriate live region and renders markup-like content as text', async () => {
    const message = '<img src="fixture">'
    const panel = mount(FeedbackPanel, { props: { message, tone: 'error' } })

    expect(panel.get('[role="alert"]').text()).toBe(message)
    expect(panel.find('img').exists()).toBe(false)
    await panel.setProps({ tone: 'status' })
    expect(panel.get('[role="status"]').text()).toBe(message)
})

test('disables the submit action and exposes a pending label while saving', async () => {
    const control = mount(SubmitButton, {
        props: { label: 'Save', pendingLabel: 'Saving…', pending: false },
    })
    const button = control.get('button')
    expect(button.text()).toBe('Save')
    expect(button.element.disabled).toBe(false)

    await control.setProps({ pending: true })
    expect(button.element.disabled).toBe(true)
    expect(button.attributes('aria-busy')).toBe('true')
    expect(button.text()).toBe('Saving…')
})

test('an outstanding login prevents overlapping submissions', async () => {
    const { createI18n } = await import('vue-i18n')
    const { createMemoryHistory } = await import('vue-router')
    const { default: LoginPage } =
        await import('../resources/js/spa/LoginPage.vue')
    const { createAppRouter } = await import('../resources/js/spa/router')
    const { createSession, sessionKey } =
        await import('../resources/js/spa/session')
    const { messages } = await import('../resources/js/spa/messages')
    const { vi } = await import('vitest')
    const api = {
        login: vi.fn(() => new Promise<never>(() => {})),
        logout: vi.fn(),
        me: vi.fn(),
        updateLocale: vi.fn(),
    }
    const router = createAppRouter(createMemoryHistory())
    await router.push('/login')
    const page = mount(LoginPage, {
        global: {
            plugins: [
                router,
                createI18n({ legacy: false, locale: 'en', messages }),
            ],
            provide: { [sessionKey]: createSession(api, () => {}) },
        },
    })
    await page.get('input[name="email"]').setValue('fixture@example.test')
    await page.get('input[name="password"]').setValue('synthetic-password')
    await page.get('form').trigger('submit')
    await page.get('form').trigger('submit')

    expect(api.login).toHaveBeenCalledOnce()
    expect(page.get('button').element.disabled).toBe(true)
    expect(page.get('button').text()).toBe('Signing in…')
    page.unmount()
})
