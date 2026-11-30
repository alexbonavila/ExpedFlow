export const locales = ['es', 'ca', 'en'] as const
export type Locale = (typeof locales)[number]

export const localeNames: Readonly<Record<Locale, string>> = {
    es: 'Español',
    ca: 'Català',
    en: 'English',
}

export function isLocale(value: unknown): value is Locale {
    return locales.some((locale) => locale === value)
}
