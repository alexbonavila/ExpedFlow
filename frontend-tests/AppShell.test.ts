import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, test } from 'vitest'
import AppShell from '../resources/js/spa/AppShell.vue'

enableAutoUnmount(afterEach)

const props = {
    appName: 'ExpedFlow',
    skipLabel: 'Skip to main content',
    navigationLabel: 'Main navigation',
    toggleLabel: 'Menu',
    showNavigation: true,
}

test('focuses the main landmark through the skip link', async () => {
    const shell = mount(AppShell, { props, attachTo: document.body })
    const link = shell.get('a')
    const main = shell.get('main')

    expect(link.text()).toBe('Skip to main content')
    expect(link.attributes('href')).toBe(`#${main.attributes('id')}`)
    await link.trigger('click')
    expect(document.activeElement).toBe(main.element)
})

test('exposes the expanded state and restores focus when Escape closes navigation', async () => {
    const shell = mount(AppShell, {
        props,
        attachTo: document.body,
        slots: { navigation: '<a href="/app">Home</a>' },
    })
    const toggle = shell.get('button')
    const navigation = shell.get('nav')

    expect(toggle.attributes('aria-controls')).toBe(navigation.attributes('id'))
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    await navigation.get('a').trigger('keydown', { key: 'Escape' })
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle.element)
})

test('renders a public page without navigation or its toggle', () => {
    const shell = mount(AppShell, {
        props: { ...props, showNavigation: false },
    })

    expect(shell.find('nav').exists()).toBe(false)
    expect(shell.find('button').exists()).toBe(false)
    expect(shell.find('main').exists()).toBe(true)
})
