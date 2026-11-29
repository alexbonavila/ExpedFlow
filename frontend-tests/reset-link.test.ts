import { expect, test, vi } from 'vitest'
import { captureResetLink } from '../resources/js/spa/reset-link'

function fixture(href: string) {
    return {
        location: new URL(href, 'https://expedflow.example.test'),
        history: {
            state: { back: '/login' },
            replaceState: vi.fn<History['replaceState']>(),
        },
    }
}

test('decodes the canonical reset fragment and immediately replaces the current history entry', () => {
    const { location, history } = fixture(
        '/reset-password#token=fixture%2Btoken&email=example%2Btag%40example.test',
    )

    expect(captureResetLink(location, history)).toEqual({
        token: 'fixture+token',
        email: 'example+tag@example.test',
    })
    expect(history.replaceState).toHaveBeenCalledExactlyOnceWith(
        history.state,
        '',
        '/reset-password',
    )
})

test.each([
    '/reset-password?token=fixture&email=user@example.test',
    '/reset-password#token=one&token=two&email=user@example.test',
    '/reset-password#token=&email=user@example.test',
    '/reset-password/#token=fixture&email=',
    '/reset-password#token=fixture',
])(
    'clears an invalid reset link without accepting credentials from it (%s)',
    (href) => {
        const { location, history } = fixture(href)

        expect(captureResetLink(location, history)).toBeUndefined()
        expect(history.replaceState).toHaveBeenCalledExactlyOnceWith(
            history.state,
            '',
            location.pathname,
        )
    },
)

test('ignores unrelated routes and their anchors', () => {
    const { location, history } = fixture(
        '/login#token=fixture&email=user@example.test',
    )

    expect(captureResetLink(location, history)).toBeUndefined()
    expect(history.replaceState).not.toHaveBeenCalled()
})
