import { onScopeDispose, ref, shallowRef, watch, type WatchSource } from 'vue'
import { ApiError } from '../api'
import { useSession } from '../session'

function useAuthorizationFailure(clear: (error: ApiError) => void) {
    const session = useSession()

    return (error: unknown) => {
        if (!(error instanceof ApiError)) return
        if (error.status === 401) {
            clear(error)
            session.invalidate()
        }
        if (error.status === 403) {
            clear(error)
            void session.resolve(true)
        }
    }
}

export function watchForbidden(
    source: WatchSource<unknown>,
    clear: () => void,
) {
    return watch(
        source,
        (failure) => {
            if (failure instanceof ApiError && failure.status === 403) clear()
        },
        { flush: 'sync' },
    )
}

export function useRead<T>(
    source: WatchSource<unknown>,
    load: (signal: AbortSignal) => Promise<T>,
    enabled = () => true,
    onAuthorizationFailure?: (error: ApiError) => void,
) {
    const data = shallowRef<T>()
    const error = shallowRef<unknown>()
    const pending = ref(false)
    let request: AbortController | undefined
    function clear() {
        request?.abort()
        request = undefined
        data.value = undefined
        error.value = undefined
        pending.value = false
    }
    const authorizationFailure = useAuthorizationFailure((error) => {
        clear()
        onAuthorizationFailure?.(error)
    })

    async function reload(): Promise<boolean> {
        clear()
        if (!enabled()) return false

        const controller = new AbortController()
        request = controller
        pending.value = true
        try {
            const result = await load(controller.signal)
            if (controller.signal.aborted) return false
            data.value = result
            return true
        } catch (failure) {
            if (!controller.signal.aborted) {
                authorizationFailure(failure)
                error.value = failure
            }
            return false
        } finally {
            if (request === controller) {
                request = undefined
                pending.value = false
            }
        }
    }

    watch(source, reload, { immediate: true, flush: 'sync' })
    onScopeDispose(clear)
    return { data, error, pending, reload, clear }
}

export function useWrite(
    clearProtected: (error: ApiError) => void,
    scope?: WatchSource<unknown>,
    options: { enabled?: () => boolean; requireRefresh?: boolean } = {},
) {
    const session = useSession()
    const pending = ref(false)
    const error = shallowRef<unknown>()
    const success = ref(false)
    const refreshRequired = ref(false)
    const authorizationFailure = useAuthorizationFailure(clearProtected)
    let generation = 0
    if (scope) watch(scope, reset, { flush: 'sync' })
    onScopeDispose(reset)

    function reset() {
        generation++
        pending.value = false
        error.value = undefined
        success.value = false
        refreshRequired.value = false
    }

    async function run<T>(
        request: () => Promise<T>,
        apply?: (result: T) => void,
    ): Promise<boolean> {
        if (
            pending.value ||
            options.enabled?.() === false ||
            refreshRequired.value ||
            session.state.value.status !== 'authenticated'
        )
            return false
        const identityId = session.state.value.identity.id
        const started = generation
        const isCurrent = () =>
            started === generation &&
            session.state.value.status === 'authenticated' &&
            session.state.value.identity.id === identityId
        pending.value = true
        error.value = undefined
        success.value = false
        try {
            const result = await request()
            if (!isCurrent()) return false
            apply?.(result)
            success.value = true
            return true
        } catch (failure) {
            if (isCurrent()) {
                authorizationFailure(failure)
                error.value = failure
                refreshRequired.value =
                    options.requireRefresh !== false &&
                    failure instanceof ApiError &&
                    (['network', 'malformed', 'server', 'http'].includes(
                        failure.kind,
                    ) ||
                        failure.code === 'order_membership_conflict')
            }
            return false
        } finally {
            if (started === generation) pending.value = false
        }
    }

    async function refresh(reload: () => Promise<boolean>): Promise<void> {
        if (await reload()) reset()
    }

    return { pending, error, success, refreshRequired, run, reset, refresh }
}
