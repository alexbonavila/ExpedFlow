export const locales = ['es', 'ca', 'en'] as const
export type Locale = (typeof locales)[number]

export function isLocale(value: unknown): value is Locale {
    return locales.some((locale) => locale === value)
}
