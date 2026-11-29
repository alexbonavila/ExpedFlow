import { expect, test, vi } from 'vitest'
import {
    ApiError,
    type ApiClient,
    type Identity,
} from '../resources/js/spa/api'
import { createSession } from '../resources/js/spa/session'

const account: Identity = {
    id: 1,
    name: 'Synthetic Account',
    email: 'fixture@example.test',
    locale: 'es',
    active: true,
    permissions: ['audit.view'],
}

function fixture() {
    const api = {
        me: vi.fn<ApiClient['me']>(),
        login: vi.fn<ApiClient['login']>(),
        logout: vi.fn<ApiClient['logout']>(),
        updateLocale: vi.fn<ApiClient['updateLocale']>(),
    }
    const locale = vi.fn()
    return { api, locale, session: createSession(api, locale) }
}

function deferredIdentity() {
    let resolve: (identity: Identity) => void = () => {
        throw new Error('Identity promise was not initialized')
    }
    const promise = new Promise<Identity>((finish) => {
        resolve = finish
    })
    return { promise, resolve }
}

test('shares the pending identity request across concurrent guards', async () => {
    const { api, locale, session } = fixture()
    api.me.mockResolvedValueOnce(account)

    const first = session.resolve()
    const second = session.resolve()
    expect(first).toBe(second)
    expect(session.state.value.status).toBe('loading')
    await expect(first).resolves.toEqual({
        status: 'authenticated',
        identity: account,
    })
    expect(api.me).toHaveBeenCalledOnce()
    expect(locale).toHaveBeenCalledWith('es')
    expect(session.can('audit.view')).toBe(true)
    expect(session.can('users.manage')).toBe(false)
})

test('keeps a transport failure recoverable and distinguishes unauthenticated and forbidden', async () => {
    const { api, session } = fixture()
    const forbidden = new ApiError('forbidden', 403, 'forbidden')
    api.me
        .mockRejectedValueOnce(new ApiError('network'))
        .mockRejectedValueOnce(forbidden)
        .mockRejectedValueOnce(
            new ApiError('unauthenticated', 401, 'unauthenticated'),
        )

    await expect(session.resolve()).resolves.toMatchObject({ status: 'error' })
    await expect(session.resolve(true)).resolves.toEqual({
        status: 'error',
        error: forbidden,
    })
    await expect(session.resolve(true)).resolves.toEqual({
        status: 'anonymous',
    })
})

test('does not let a stale identity restore access after logout or switch accounts', async () => {
    const { api, session } = fixture()
    api.me.mockResolvedValueOnce(account)
    const stale = deferredIdentity()
    api.me.mockReturnValueOnce(stale.promise)
    api.logout.mockResolvedValueOnce('logged_out')
    const nextAccount = {
        ...account,
        id: 2,
        name: 'Other account',
        permissions: [],
    }
    api.login.mockResolvedValueOnce(nextAccount)

    await session.resolve()
    const obsolete = session.resolve(true)
    await Promise.resolve()
    await expect(session.logout()).resolves.toBe(true)
    expect(api.me.mock.calls[1]?.[0]?.aborted).toBe(true)
    expect(session.can('audit.view')).toBe(false)
    await session.login({
        email: nextAccount.email,
        password: 'fixture-password',
    })
    stale.resolve(account)
    await obsolete

    expect(session.state.value).toEqual({
        status: 'authenticated',
        identity: nextAccount,
    })
    expect(session.can('audit.view')).toBe(false)
})

test('preserves a session after an unconfirmed logout and clears it on a definitive 401', async () => {
    const { api, session } = fixture()
    api.me.mockResolvedValueOnce(account)
    api.logout
        .mockRejectedValueOnce(new ApiError('network'))
        .mockRejectedValueOnce(
            new ApiError('unauthenticated', 401, 'unauthenticated'),
        )

    await session.resolve()
    await expect(session.logout()).rejects.toMatchObject({ kind: 'network' })
    expect(session.state.value.status).toBe('authenticated')
    await expect(session.logout()).resolves.toBe(true)
    expect(session.state.value.status).toBe('anonymous')
})

test('serializes locale changes and applies the locale only after server confirmation', async () => {
    const { api, locale, session } = fixture()
    api.me.mockResolvedValueOnce(account)
    const saved = deferredIdentity()
    api.updateLocale.mockReturnValueOnce(saved.promise)
    await session.resolve()

    const first = session.updateLocale('ca')
    await expect(session.updateLocale('en')).resolves.toBe(false)
    expect(locale).toHaveBeenCalledExactlyOnceWith('es')
    saved.resolve({ ...account, locale: 'ca' })
    await expect(first).resolves.toBe(true)
    expect(api.updateLocale).toHaveBeenCalledExactlyOnceWith('ca')
    expect(locale).toHaveBeenLastCalledWith('ca')
})

test('ignores a locale response when the active identity has been invalidated', async () => {
    const { api, locale, session } = fixture()
    api.me.mockResolvedValueOnce(account)
    const saved = deferredIdentity()
    api.updateLocale.mockReturnValueOnce(saved.promise)
    await session.resolve()

    const update = session.updateLocale('ca')
    session.invalidate()
    saved.resolve({ ...account, locale: 'ca' })

    await expect(update).resolves.toBe(false)
    expect(session.state.value.status).toBe('anonymous')
    expect(locale).toHaveBeenCalledExactlyOnceWith('es')
})
