import { ApiError } from './api'
import type { MessageKey } from './messages'

export type ErrorMessage =
    | { key: Exclude<MessageKey, 'rateLimitedFor'> }
    | { key: 'rateLimitedFor'; values: { seconds: number } }

export function errorMessage(error: unknown): ErrorMessage {
    if (!(error instanceof ApiError)) return { key: 'requestFailed' }

    if (
        error.kind === 'unauthenticated' &&
        error.code === 'invalid_credentials'
    ) {
        return { key: 'invalidCredentials' }
    }
    if (error.kind === 'validation' && error.code === 'invalid_reset_token') {
        return { key: 'invalidResetLink' }
    }
    if (error.kind === 'rateLimited') {
        return error.retryAfter === undefined
            ? { key: 'rateLimited' }
            : { key: 'rateLimitedFor', values: { seconds: error.retryAfter } }
    }

    switch (error.kind) {
        case 'unauthenticated':
        case 'forbidden':
        case 'notFound':
        case 'validation':
        case 'csrf':
        case 'network':
            return { key: error.kind }
        default:
            return { key: 'requestFailed' }
    }
}
