import { expect, test, vi } from 'vitest'
import {
    readAnonymousLocale,
    rememberAnonymousLocale,
} from '../resources/js/spa/locale-preference'

test('uses a supported anonymous preference or the installation fallback', () => {
    expect(readAnonymousLocale('es', () => ({ getItem: () => 'ca' }))).toBe(
        'ca',
    )
    expect(readAnonymousLocale('es', () => ({ getItem: () => 'de' }))).toBe(
        'es',
    )
    expect(
        readAnonymousLocale('en', () => {
            throw new Error('Storage unavailable')
        }),
    ).toBe('en')
})

test('only stores the non-sensitive locale preference and handles unavailable storage', () => {
    const setItem = vi.fn()
    rememberAnonymousLocale('en', () => ({ setItem }))
    expect(setItem).toHaveBeenCalledExactlyOnceWith('expedflow.locale', 'en')
    expect(() =>
        rememberAnonymousLocale('ca', () => {
            throw new Error('Storage unavailable')
        }),
    ).not.toThrow()
})
