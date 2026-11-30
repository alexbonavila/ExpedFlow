import { useI18n } from 'vue-i18n'
import { ApiError } from './api'
import type { MessageKey } from './messages'

export function useFieldErrors(error: () => unknown) {
    const { t } = useI18n()
    return (field: string, message: MessageKey = 'invalidField') => {
        const failure = error()
        if (failure instanceof ApiError && failure.fieldErrors?.has(field))
            return t(message)
    }
}
