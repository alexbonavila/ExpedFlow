import { expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { ApiError, type ApiClient } from '../resources/js/spa/api'
import { createAppRouter } from '../resources/js/spa/router'
import { createSession } from '../resources/js/spa/session'
import { protectRoutes, safeReturn } from '../resources/js/spa/sign-in'

function fixture() {
    const api = {
        me: vi.fn<ApiClient['me']>(),
        login: vi.fn<ApiClient['login']>(),
        logout: vi.fn<ApiClient['logout']>(),
        updateLocale: vi.fn<ApiClient['updateLocale']>(),
    }
    const session = createSession(api, () => {})
    const router = createAppRouter(createMemoryHistory())
    protectRoutes(router, session)
    return { api, session, router }
}

test('redirects an anonymous protected entry to sign-in with a fixed internal destination', async () => {
    const { api, router } = fixture()
    api.me.mockRejectedValueOnce(new ApiError('unauthenticated', 401))

    await router.push('/app?return=https://other.example.test')
    expect(router.currentRoute.value.fullPath).toBe('/login?return=/app')
    expect(api.me).toHaveBeenCalledOnce()
})

test.each([new ApiError('forbidden', 403), new ApiError('server', 500)])(
    'keeps a %s session lookup on the protected route for recovery',
    async (failure) => {
        const { api, session, router } = fixture()
        api.me.mockRejectedValueOnce(failure)

        await router.push('/app')
        expect(router.currentRoute.value.name).toBe('home')
        expect(session.state.value).toMatchObject({
            status: 'error',
            error: failure,
        })
    },
)

test('preserves an exact recognized administration path for sign-in without query or fragment', async () => {
    const { api, router } = fixture()
    api.me.mockRejectedValueOnce(new ApiError('unauthenticated', 401))

    await router.push('/app/templates?case=42#untrusted')
    expect(router.currentRoute.value.fullPath).toBe(
        '/login?return=/app/templates',
    )
})

test.each([
    '//other.test/app',
    '/app/unknown',
    '/app/templates#value',
    '/app/templates?value',
    ['/app/templates'],
])('rejects unsafe return target %j', (value) => {
    const { router } = fixture()
    expect(safeReturn(router, value)).toBe('/app')
})

test('restores an exact Phase N dynamic route after authentication', async () => {
    const { api, router } = fixture()
    api.me.mockRejectedValueOnce(new ApiError('unauthenticated', 401))
    await router.push('/app/cases/trash/42')
    expect(router.currentRoute.value.fullPath).toBe(
        '/login?return=/app/cases/trash/42',
    )
    expect(safeReturn(router, '/app/cases/042')).toBe('/app')
    expect(safeReturn(router, '/app/cases/42/')).toBe('/app')
})
