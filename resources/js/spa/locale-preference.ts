import type { InjectionKey } from 'vue'
import { isLocale, type Locale } from './locale'

const preferenceKey = 'expedflow.locale'
const browserStorage = () => window.localStorage
export const anonymousLocaleKey: InjectionKey<(locale: Locale) => void> =
    Symbol('anonymous locale')

export function readAnonymousLocale(
    fallback: Locale,
    storage: () => Pick<Storage, 'getItem'> = browserStorage,
): Locale {
    try {
        const preference = storage().getItem(preferenceKey)
        if (isLocale(preference)) return preference
    } catch {
        return fallback
    }
    return fallback
}

export function rememberAnonymousLocale(
    locale: Locale,
    storage: () => Pick<Storage, 'setItem'> = browserStorage,
): void {
    try {
        storage().setItem(preferenceKey, locale)
    } catch {
        // The preference still applies to the current document.
    }
}
