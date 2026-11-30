import { ref, shallowRef } from 'vue'

export function useSubmission() {
    const pending = ref(false)
    const failure = shallowRef<unknown>()

    async function run(
        submit: () => Promise<void>,
        onFailure?: (error: unknown) => void,
    ): Promise<void> {
        if (pending.value) return
        pending.value = true
        failure.value = undefined
        try {
            await submit()
        } catch (error) {
            onFailure?.(error)
            failure.value = error
        } finally {
            pending.value = false
        }
    }

    return { pending, failure, run }
}
