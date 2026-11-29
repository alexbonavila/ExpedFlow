import type { InjectionKey, ShallowRef } from 'vue'

export interface ResetLink {
    email: string
    token: string
}

export function captureResetLink(
    location: Pick<Location, 'pathname' | 'hash' | 'search'>,
    history: Pick<History, 'replaceState' | 'state'>,
): ResetLink | undefined {
    const { pathname, hash, search } = location
    if (pathname !== '/reset-password' && pathname !== '/reset-password/')
        return
    if (hash || search) history.replaceState(history.state, '', pathname)

    const fields = new URLSearchParams(hash.slice(1))
    const [token] = fields.getAll('token')
    const [email] = fields.getAll('email')
    if (
        fields.size !== 2 ||
        !token ||
        !email ||
        token.length > 255 ||
        email.length > 255
    )
        return

    return { email, token }
}

export const resetLinkKey: InjectionKey<
    ShallowRef<ResetLink | null | undefined>
> = Symbol('reset link')
