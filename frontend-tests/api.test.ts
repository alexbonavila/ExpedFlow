import { expect, test, vi } from 'vitest'
import { createApiClient } from '../resources/js/spa/api'

const identity = {
    id: 42,
    name: 'Synthetic Account',
    email: 'fixture@example.test',
    locale: 'ca',
    active: true,
    permissions: ['clients.view'],
}

function fixture(initialCookies = '') {
    let cookies = initialCookies
    const send = vi.fn<typeof fetch>()
    const api = createApiClient(
        () => 'ca',
        send,
        () => cookies,
    )

    return {
        api,
        send,
        issueCookie(value: string) {
            send.mockImplementationOnce(async () => {
                cookies = value
                return new Response(null, { status: 204 })
            })
        },
    }
}

test('uses the native CSRF cookie and fixed same-origin transport for login', async () => {
    const { api, send, issueCookie } = fixture('XSRF-TOKEN=old')
    issueCookie('other=1; XSRF-TOKEN=fake%2Btoken%3D; flag=1')
    send.mockResolvedValueOnce(Response.json({ data: identity }))
    const credentials = {
        email: identity.email,
        password: 'synthetic-password',
    }

    await expect(api.login(credentials)).resolves.toEqual(identity)

    expect(send.mock.calls.map(([path]) => path)).toEqual([
        '/sanctum/csrf-cookie',
        '/api/v1/auth/login',
    ])
    for (const [, request] of send.mock.calls) {
        expect(request).toMatchObject({
            mode: 'same-origin',
            credentials: 'same-origin',
            redirect: 'error',
            referrer: '/',
            cache: 'no-store',
        })
        expect(new Headers(request?.headers).get('Authorization')).toBeNull()
        expect(new Headers(request?.headers).get('Accept-Language')).toBe('ca')
        expect(new Headers(request?.headers).get('Accept')).toBe(
            'application/json',
        )
    }
    expect(
        new Headers(send.mock.calls[0]?.[1]?.headers).get('X-XSRF-TOKEN'),
    ).toBeNull()
    expect(
        new Headers(send.mock.calls[1]?.[1]?.headers).get('X-XSRF-TOKEN'),
    ).toBe('fake+token=')
    expect(
        new Headers(send.mock.calls[1]?.[1]?.headers).get('Content-Type'),
    ).toBe('application/json')
    expect(send.mock.calls[1]?.[1]?.body).toBe(JSON.stringify(credentials))
})

test('refreshes CSRF on explicit retry without replaying the failed write', async () => {
    const { api, send, issueCookie } = fixture('XSRF-TOKEN=stale')
    send.mockResolvedValueOnce(
        Response.json(
            { code: 'csrf_mismatch', message: 'Expired' },
            { status: 419 },
        ),
    )

    await expect(api.logout()).rejects.toMatchObject({
        kind: 'csrf',
        status: 419,
        code: 'csrf_mismatch',
    })
    expect(send).toHaveBeenCalledTimes(1)

    issueCookie('XSRF-TOKEN=fresh')
    send.mockResolvedValueOnce(
        Response.json({ code: 'logged_out', message: 'Signed out' }),
    )
    await expect(api.logout()).resolves.toBe('logged_out')
    expect(send.mock.calls.map(([path]) => path)).toEqual([
        '/api/v1/auth/logout',
        '/sanctum/csrf-cookie',
        '/api/v1/auth/logout',
    ])
    expect(
        new Headers(send.mock.calls[2]?.[1]?.headers).get('X-XSRF-TOKEN'),
    ).toBe('fresh')
    expect(send.mock.calls[2]?.[1]?.body).toBeUndefined()
})

test.each(['XSRF-TOKEN=%ZZ', 'XSRF-TOKEN=', 'XSRF-TOKEN=%0A', 'other=value'])(
    'stops when preflight leaves an unusable cookie (%s)',
    async (cookies) => {
        const { api, send, issueCookie } = fixture()
        issueCookie(cookies)

        await expect(api.forgotPassword(identity.email)).rejects.toMatchObject({
            kind: 'csrf',
        })
        expect(send).toHaveBeenCalledTimes(1)
    },
)

test('reads without an XSRF header and uses the exact identity shape', async () => {
    const { api, send } = fixture('XSRF-TOKEN=fixture')
    send.mockResolvedValueOnce(Response.json({ data: identity }))

    await expect(api.me()).resolves.toEqual(identity)
    expect(send.mock.calls[0]?.[0]).toBe('/api/v1/me')
    expect(
        new Headers(send.mock.calls[0]?.[1]?.headers).get('X-XSRF-TOKEN'),
    ).toBeNull()
})

test.each([
    [400, 'badRequest'],
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [404, 'notFound'],
    [405, 'methodNotAllowed'],
    [409, 'conflict'],
    [413, 'payloadTooLarge'],
    [419, 'csrf'],
    [422, 'validation'],
    [429, 'rateLimited'],
    [500, 'server'],
    [503, 'server'],
] as const)(
    'normalizes HTTP %i without exposing the response message',
    async (status, kind) => {
        const { api, send } = fixture()
        send.mockResolvedValueOnce(
            Response.json(
                { code: 'fixture_code', message: 'Private diagnostic' },
                { status },
            ),
        )

        await expect(api.me()).rejects.toMatchObject({
            kind,
            status,
            code: 'fixture_code',
            message: kind,
            fieldErrors: undefined,
        })
    },
)

test('keeps validation field data and numeric retry timing', async () => {
    const { api, send } = fixture()
    send.mockResolvedValueOnce(
        Response.json(
            {
                message: 'Invalid',
                code: 'validation_failed',
                errors: { email: ['Invalid email'], password: [] },
            },
            { status: 422 },
        ),
    )
    send.mockResolvedValueOnce(
        Response.json(
            { message: 'Wait', code: 'rate_limited', errors: {} },
            { status: 429, headers: { 'Retry-After': '15' } },
        ),
    )

    await expect(api.me()).rejects.toMatchObject({
        fieldErrors: new Map([
            ['email', ['Invalid email']],
            ['password', []],
        ]),
    })
    await expect(api.me()).rejects.toMatchObject({
        retryAfter: 15,
        fieldErrors: new Map(),
    })
})

test('keeps an HTTP failure for an HTML proxy response and rejects malformed success', async () => {
    const { api, send } = fixture()
    send.mockResolvedValueOnce(
        new Response('<html>private proxy diagnostic</html>', {
            status: 503,
            headers: { 'Content-Type': 'text/html' },
        }),
    )
    send.mockResolvedValueOnce(
        Response.json({ data: { ...identity, permissions: null } }),
    )
    send.mockResolvedValueOnce(
        new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    )

    await expect(api.me()).rejects.toMatchObject({
        kind: 'server',
        status: 503,
        code: undefined,
    })
    await expect(api.me()).rejects.toMatchObject({
        kind: 'malformed',
        status: 200,
    })
    await expect(api.me()).rejects.toMatchObject({
        kind: 'malformed',
        status: 200,
    })
})

test('does not replay an ambiguous write and distinguishes an aborted read', async () => {
    const { api, send } = fixture('XSRF-TOKEN=fixture')
    send.mockRejectedValueOnce(new TypeError('Network failure'))
    const controller = new AbortController()
    send.mockImplementationOnce(async (_, options) => {
        expect(options?.signal).toBe(controller.signal)
        controller.abort()
        throw controller.signal.reason
    })

    await expect(api.updateLocale('en')).rejects.toMatchObject({
        kind: 'network',
    })
    expect(send).toHaveBeenCalledTimes(1)
    await expect(api.me(controller.signal)).rejects.toMatchObject({
        kind: 'aborted',
    })
})

test('uses the canonical recovery and locale operations and payloads', async () => {
    const { api, send } = fixture('XSRF-TOKEN=fixture')
    const input = {
        email: identity.email,
        token: 'fixture',
        password: 'synthetic-new-password',
        password_confirmation: 'synthetic-new-password',
    }
    send.mockResolvedValueOnce(
        Response.json({ code: 'recovery_requested', message: 'Accepted' }),
    )
    send.mockResolvedValueOnce(
        Response.json({ code: 'password_reset', message: 'Changed' }),
    )
    send.mockResolvedValueOnce(Response.json({ data: identity }))

    await expect(api.forgotPassword(identity.email)).resolves.toBe(
        'recovery_requested',
    )
    await expect(api.resetPassword(input)).resolves.toBe('password_reset')
    await expect(api.updateLocale('ca')).resolves.toEqual(identity)
    expect(
        send.mock.calls.map(([path, request]) => [
            path,
            request?.method,
            request?.body,
        ]),
    ).toEqual([
        [
            '/api/v1/auth/forgot-password',
            'POST',
            JSON.stringify({ email: identity.email }),
        ],
        ['/api/v1/auth/reset-password', 'POST', JSON.stringify(input)],
        ['/api/v1/me/locale', 'PATCH', JSON.stringify({ locale: 'ca' })],
    ])
})
