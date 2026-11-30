import { computed, type Ref } from 'vue'
import { useWrite } from '../administration/requests'
import { ApiError } from '../api'
import { useScopedRead } from '../cases/scope'

export function useBoardState<T>(
    scope: Readonly<Ref<string | undefined>>,
    load: (signal: AbortSignal) => Promise<T>,
    reject: (error: unknown) => void,
    reconcileValidation = false,
) {
    const read = useScopedRead(scope, load, reject)
    const write = useWrite(
        (error) => {
            read.clear()
            reject(error)
        },
        scope,
        {
            enabled: () =>
                !!scope.value && !!read.data.value && !read.pending.value,
        },
    )
    const { data, pending, error } = read
    const busy = computed(() => pending.value || write.pending.value)
    const enabled = computed(
        () =>
            !!scope.value &&
            !!data.value &&
            !busy.value &&
            !write.refreshRequired.value,
    )

    async function persist<Result>(
        request: () => Promise<Result>,
        apply?: (result: Result) => void,
    ) {
        if (!enabled.value) return
        if (await write.run(request, apply)) {
            return read.reload()
        } else if (
            write.error.value instanceof ApiError &&
            (write.error.value.status === 404 ||
                write.error.value.status === 409 ||
                (reconcileValidation && write.error.value.status === 422))
        ) {
            write.refreshRequired.value = true
        }
        return false
    }
    async function refresh() {
        if (!busy.value) await write.refresh(read.reload)
    }
    return {
        data,
        pending,
        error,
        enabled,
        busy,
        persist,
        refresh,
        writeError: write.error,
        saved: write.success,
        refreshRequired: write.refreshRequired,
    }
}
