import { computed, inject, shallowRef, type InjectionKey } from 'vue'
import {
    ApiError,
    type ApiClient,
    type Credentials,
    type Identity,
    type Locale,
} from './api'

type SessionState =
    | { status: 'unknown' | 'loading' | 'anonymous' }
    | { status: 'authenticated'; identity: Identity }
    | { status: 'error'; error: unknown }

type IdentityApi = Pick<ApiClient, 'me' | 'login' | 'logout' | 'updateLocale'>
type PendingWrite = 'login' | 'logout' | 'locale'

function isUnauthenticated(error: unknown): boolean {
    return error instanceof ApiError && error.status === 401
}

export function createSession(
    api: IdentityApi,
    useAccountLocale: (locale: Locale) => void,
) {
    const current = shallowRef<SessionState>({ status: 'unknown' })
    const write = shallowRef<PendingWrite>()
    let generation = 0
    let read:
        | { controller: AbortController; promise: Promise<SessionState> }
        | undefined

    function applyIdentity(identity: Identity): void {
        if (!identity.active) {
            current.value = { status: 'anonymous' }
            return
        }
        useAccountLocale(identity.locale)
        current.value = { status: 'authenticated', identity }
    }

    function stopRead(): void {
        const previous = read
        read = undefined
        previous?.controller.abort()
    }

    function invalidate(): void {
        generation++
        stopRead()
        current.value = { status: 'anonymous' }
    }

    function resolve(revalidate = false): Promise<SessionState> {
        if (read) return read.promise
        if (
            write.value ||
            (!revalidate && current.value.status !== 'unknown')
        ) {
            return Promise.resolve(current.value)
        }

        const controller = new AbortController()
        if (current.value.status !== 'authenticated')
            current.value = { status: 'loading' }
        const promise = Promise.resolve().then(async () => {
            try {
                const identity = await api.me(controller.signal)
                if (!controller.signal.aborted) applyIdentity(identity)
            } catch (error) {
                if (!controller.signal.aborted) {
                    current.value = isUnauthenticated(error)
                        ? { status: 'anonymous' }
                        : { status: 'error', error }
                }
            } finally {
                if (read?.controller === controller) read = undefined
            }
            return current.value
        })
        read = { controller, promise }
        return promise
    }

    function startWrite(operation: PendingWrite): boolean {
        if (write.value) return false
        write.value = operation
        stopRead()
        if (current.value.status === 'loading')
            current.value = { status: 'unknown' }
        return true
    }

    async function login(credentials: Credentials): Promise<boolean> {
        if (!startWrite('login')) return false
        const started = generation

        try {
            const identity = await api.login(credentials)
            if (started !== generation) return false
            applyIdentity(identity)
            return current.value.status === 'authenticated'
        } finally {
            write.value = undefined
        }
    }

    async function logout(): Promise<boolean> {
        if (!startWrite('logout')) return false

        try {
            await api.logout()
            invalidate()
            return true
        } catch (error) {
            if (!isUnauthenticated(error)) throw error
            invalidate()
            return true
        } finally {
            write.value = undefined
        }
    }

    async function updateLocale(locale: Locale): Promise<boolean> {
        if (current.value.status !== 'authenticated' || !startWrite('locale'))
            return false
        const started = generation

        try {
            const identity = await api.updateLocale(locale)
            if (started !== generation) return false
            applyIdentity(identity)
            return current.value.status === 'authenticated'
        } catch (error) {
            if (isUnauthenticated(error)) invalidate()
            throw error
        } finally {
            write.value = undefined
        }
    }

    return {
        state: computed(() => current.value),
        pendingWrite: computed(() => write.value),
        can: (permission: string) =>
            current.value.status === 'authenticated' &&
            current.value.identity.permissions.includes(permission),
        invalidate,
        resolve,
        login,
        logout,
        updateLocale,
    }
}

export type Session = ReturnType<typeof createSession>

export const sessionKey: InjectionKey<Session> = Symbol('session')

export function useSession(): Session {
    const session = inject(sessionKey)
    if (!session) throw new Error('Session service was not provided')
    return session
}
