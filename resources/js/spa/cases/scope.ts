import { computed, inject, ref, watch, type InjectionKey, type Ref } from 'vue'
import { useRead, useWrite } from '../administration/requests'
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
        if (error instanceof ApiError && error.status === 403)
            denied.value = true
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
    return useRead(scope, load, () => !!scope.value, reject)
}

export function useScopedWrite(
    scope: Readonly<Ref<string | undefined>>,
    reject: (error: unknown) => void,
) {
    return useWrite(reject, scope, {
        enabled: () => !!scope.value,
        requireRefresh: false,
    })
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
