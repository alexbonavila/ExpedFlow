import {
    computed,
    inject,
    onScopeDispose,
    ref,
    shallowRef,
    watch,
    type InjectionKey,
    type Ref,
} from 'vue'
import { ApiError } from '../api'
import { useSession, type Session } from '../session'
import type { CasesApi } from './requests'

export const casesApiKey: InjectionKey<CasesApi> = Symbol('Cases API')

export function useCasesApi(): CasesApi {
    const api = inject(casesApiKey)
    if (!api) throw new Error('Cases API was not provided')
    return api
}

export function sessionScope(
    current: Session['state']['value'],
): string | undefined {
    if (current.status !== 'authenticated') return undefined
    return JSON.stringify([
        current.identity.id,
        [...current.identity.permissions].sort(),
    ])
}

export function useCaseAccess(allowed: () => boolean) {
    const session = useSession()
    const denied = ref(false)
    const identityScope = computed(() => sessionScope(session.state.value))
    watch(
        identityScope,
        () => {
            denied.value = false
        },
        { flush: 'sync' },
    )
    const scope = computed(() =>
        allowed() && !denied.value ? identityScope.value : undefined,
    )

    function reject(error: unknown) {
        if (!(error instanceof ApiError)) return
        if (error.status === 401) session.invalidate()
        if (error.status === 403) {
            denied.value = true
            void session.resolve(true)
        }
    }

    return {
        scope,
        denied,
        reject,
        retry: () => {
            denied.value = false
        },
    }
}

export function useScopedRead<T>(
    scope: Readonly<Ref<string | undefined>>,
    load: (signal: AbortSignal) => Promise<T>,
    reject: (error: unknown) => void,
) {
    const data = shallowRef<T>()
    const error = shallowRef<unknown>()
    const pending = ref(false)
    let active: AbortController | undefined

    function clear() {
        active?.abort()
        active = undefined
        data.value = undefined
        error.value = undefined
        pending.value = false
    }

    async function reload() {
        clear()
        if (!scope.value) return
        const controller = new AbortController()
        active = controller
        pending.value = true
        try {
            const result = await load(controller.signal)
            if (!controller.signal.aborted) data.value = result
        } catch (failure) {
            if (controller.signal.aborted) return
            reject(failure)
            if (!controller.signal.aborted) error.value = failure
        } finally {
            if (active === controller) {
                active = undefined
                pending.value = false
            }
        }
    }

    watch(
        scope,
        () => {
            void reload()
        },
        { immediate: true, flush: 'sync' },
    )
    onScopeDispose(clear)
    return { data, error, pending, reload, clear }
}

export function useScopedWrite(
    scope: Readonly<Ref<string | undefined>>,
    reject: (error: unknown) => void,
) {
    const pending = ref(false)
    const error = shallowRef<unknown>()
    let generation = 0
    function reset() {
        generation++
        pending.value = false
        error.value = undefined
    }
    watch(scope, reset, { flush: 'sync' })
    onScopeDispose(reset)

    async function run<T>(
        operation: () => Promise<T>,
        success: (data: T) => void,
    ) {
        if (!scope.value || pending.value) return
        const token = generation
        pending.value = true
        error.value = undefined
        try {
            const result = await operation()
            if (token === generation) success(result)
        } catch (failure) {
            if (token !== generation) return
            reject(failure)
            if (token === generation) error.value = failure
        } finally {
            if (token === generation) pending.value = false
        }
    }

    return { pending, error, run, reset }
}

export function fieldErrors(error: unknown, field: string): readonly string[] {
    return error instanceof ApiError
        ? (error.fieldErrors?.get(field) ?? [])
        : []
}

export function ambiguousWrite(error: unknown): boolean {
    return (
        error instanceof ApiError &&
        (error.kind === 'network' ||
            error.kind === 'malformed' ||
            error.kind === 'aborted' ||
            (error.status !== undefined && error.status >= 500))
    )
}
