import { expect, test } from 'vitest'
import { ApiError, locales } from '../resources/js/spa/api'
import { errorMessage } from '../resources/js/spa/error-message'
import { messages } from '../resources/js/spa/messages'

test('keeps message keys and interpolation fields consistent in all supported locales', () => {
    const interpolation = (catalog: Record<string, string>) =>
        Object.fromEntries(
            Object.entries(catalog).map(([key, text]) => [
                key,
                text.match(/\{[^}]+\}/g),
            ]),
        )

    for (const locale of locales) {
        expect(Object.keys(messages[locale])).toEqual(Object.keys(messages.en))
        expect(
            Object.values(messages[locale]).every((text) => text.trim() !== ''),
        ).toBe(true)
        expect(interpolation(messages[locale])).toEqual(
            interpolation(messages.en),
        )
    }
})

test('uses known local messages without surfacing private response text', () => {
    expect(errorMessage(new Error('database error on a private path'))).toEqual(
        { key: 'requestFailed' },
    )
    expect(
        errorMessage(
            new ApiError('unauthenticated', 401, 'invalid_credentials'),
        ),
    ).toEqual({ key: 'invalidCredentials' })
    expect(
        errorMessage(new ApiError('unauthenticated', 401, 'unauthenticated')),
    ).toEqual({ key: 'unauthenticated' })
    expect(errorMessage(new ApiError('forbidden', 403, 'forbidden'))).toEqual({
        key: 'forbidden',
    })
    expect(
        errorMessage(new ApiError('validation', 422, 'invalid_reset_token')),
    ).toEqual({ key: 'invalidResetLink' })
    expect(
        errorMessage(
            new ApiError('rateLimited', 429, 'rate_limited', undefined, 12),
        ),
    ).toEqual({ key: 'rateLimitedFor', values: { seconds: 12 } })
})
