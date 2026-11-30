import { mount } from '@vue/test-utils'
import { h } from 'vue'
import { expect, test } from 'vitest'
import FeedbackPanel from '../resources/js/spa/FeedbackPanel.vue'
import FormField from '../resources/js/spa/FormField.vue'
import RecordTable from '../resources/js/spa/RecordTable.vue'
import SubmitButton from '../resources/js/spa/SubmitButton.vue'
import TextField from '../resources/js/spa/TextField.vue'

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

test('forwards model updates and native field attributes through one labeled input', async () => {
    const field = mount(TextField, {
        props: {
            label: 'Account name',
            type: 'text',
            modelValue: 'Initial',
            error: 'Required',
        },
        attrs: {
            name: 'account',
            autocomplete: 'off',
            required: true,
            maxlength: 125,
        },
    })
    const input = field.get('input')
    expect(input.attributes('name')).toBe('account')
    expect(input.attributes('autocomplete')).toBe('off')
    expect(input.element.required).toBe(true)
    expect(input.element.maxLength).toBe(125)
    expect(input.attributes('id')).toBe(field.get('label').attributes('for'))
    expect(input.attributes('aria-describedby')).toBe(
        field.get('p').attributes('id'),
    )
    await input.setValue('Edited')
    expect(field.emitted('update:modelValue')).toEqual([['Edited']])
})

test('retains the caption and column headings in a keyboard accessible record table', () => {
    const view = mount(RecordTable, {
        props: { caption: 'Accounts' },
        slots: {
            head: () => h('th', { scope: 'col' }, 'Name'),
            default: () => h('tr', [h('td', 'Example')]),
        },
    })
    expect(view.get('[role="region"]').attributes()).toMatchObject({
        'aria-label': 'Accounts',
        tabindex: '0',
    })
    expect(view.get('caption').text()).toBe('Accounts')
    expect(view.get('thead th[scope="col"]').text()).toBe('Name')
    expect(view.get('tbody td').text()).toBe('Example')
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
