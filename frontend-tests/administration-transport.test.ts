import { expect, it, vi } from 'vitest'
import { createApiClient } from '../resources/js/spa/api'

const account = {
    id: 5,
    name: 'Test',
    email: 'account@example.test',
    locale: 'en',
    active: true,
}
function transport() {
    const fetch = vi.fn<typeof globalThis.fetch>()
    const api = createApiClient(
        () => 'ca',
        fetch,
        () => 'XSRF-TOKEN=synthetic%3D',
    )
    function respond(data: unknown, status = 200) {
        fetch.mockResolvedValueOnce(Response.json(data, { status }))
    }
    return { api, fetch, respond }
}

it('serializes a complete user query and validates exact create status and method', async () => {
    const { api, fetch, respond } = transport()
    respond({ data: [account] })
    await expect(
        api.users({
            q: 'a & b',
            active: '0',
            sort: 'email',
            direction: 'desc',
        }),
    ).resolves.toEqual([account])
    expect(fetch.mock.calls[0]?.[0]).toBe(
        '/api/v1/users?q=a+%26+b&active=0&sort=email&direction=desc',
    )
    const input = {
        name: 'Test',
        email: 'account@example.test',
        password: 'unit-only-password',
    }
    respond({ data: account }, 200)
    await expect(api.createUser(input)).rejects.toMatchObject({
        kind: 'malformed',
        status: 200,
    })
    respond({ data: account }, 201)
    await expect(api.createUser(input)).resolves.toEqual(account)
    expect(fetch.mock.calls[2]?.[1]).toMatchObject({
        method: 'POST',
        body: JSON.stringify(input),
        credentials: 'same-origin',
        cache: 'no-store',
    })
    expect(
        new Headers(fetch.mock.calls[2]?.[1]?.headers).get('X-XSRF-TOKEN'),
    ).toBe('synthetic=')
})

it('uses complete membership arrays, exact action codes and no automatic 419 replay', async () => {
    const { api, fetch, respond } = transport()
    respond({ data: { roles: [], permissions: [] } })
    await expect(api.replaceUserRoles(5, [])).resolves.toEqual({
        roles: [],
        permissions: [],
    })
    expect(fetch.mock.calls[0]).toEqual([
        '/api/v1/users/5/roles',
        expect.objectContaining({ method: 'PUT', body: '{"role_ids":[]}' }),
    ])
    respond({ message: 'Expired', code: 'csrf_token_mismatch' }, 419)
    await expect(api.deleteStatus(5)).rejects.toMatchObject({
        kind: 'csrf',
        code: 'csrf_token_mismatch',
    })
    expect(fetch).toHaveBeenCalledTimes(2)
    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }))
    respond({ message: 'Removed', code: 'status_deleted' })
    await expect(api.deleteStatus(5)).resolves.toBe('status_deleted')
    expect(fetch.mock.calls[2]?.[0]).toBe('/sanctum/csrf-cookie')
    expect(fetch.mock.calls[3]?.[1]?.method).toBe('DELETE')
})

it('rejects unsafe identifiers, duplicate order members and foreign resource scopes', async () => {
    const { api, fetch, respond } = transport()
    expect(() => api.user(Number.MAX_SAFE_INTEGER + 1)).toThrow('badRequest')
    expect(() => api.orderStatuses([1, 1])).toThrow('badRequest')
    expect(fetch).not.toHaveBeenCalled()
    respond({ data: { ...account, id: 6 } })
    await expect(api.user(5)).rejects.toMatchObject({ kind: 'malformed' })
    respond({
        data: [
            {
                id: 8,
                expedient_type_id: 2,
                name: 'Blueprint',
                position: 0,
                description: null,
                created_at: null,
                updated_at: null,
            },
        ],
    })
    await expect(api.templates(1)).rejects.toMatchObject({ kind: 'malformed' })
})
