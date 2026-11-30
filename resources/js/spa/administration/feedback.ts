import { ApiError } from '../api'
import type { MessageKey } from '../messages'

const messages: ReadonlyMap<string, MessageKey> = new Map([
    ['email_conflict', 'emailConflict'],
    ['self_disable', 'selfDisable'],
    ['last_active_admin', 'lastActiveAdmin'],
    ['status_referenced', 'statusReferenced'],
    ['order_membership_conflict', 'orderConflict'],
    ['invalid_filters', 'auditInvalidFilters'],
    ['invalid_range', 'auditInvalidRange'],
    ['narrow_filters', 'auditNarrowFilters'],
    ['role_name_conflict', 'roleNameConflict'],
    ['system_role', 'systemRole'],
    ['role_assigned', 'roleAssigned'],
    ['self_demotion', 'selfDemotion'],
])

export function administrationError(error: unknown): MessageKey | undefined {
    return error instanceof ApiError && error.code
        ? messages.get(error.code)
        : undefined
}

export { useFieldErrors } from '../use-field-errors'
