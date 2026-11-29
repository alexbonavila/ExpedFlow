import { useI18n } from 'vue-i18n'
import { errorMessage } from './error-message'

export function useErrorText() {
    const { t } = useI18n()

    return (error: unknown): string => {
        const message = errorMessage(error)
        return 'values' in message
            ? t(message.key, message.values)
            : t(message.key)
    }
}
