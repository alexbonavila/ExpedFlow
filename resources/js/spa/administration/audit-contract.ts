// Stable audit identifiers from the v1 contract.
export const auditEvents = [
    'user.initialized',
    'user.created',
    'user.updated',
    'user.enabled',
    'user.disabled',
    'user.password_changed',
    'user.password_recovered',
    'user.roles_changed',
    'user.token_issued',
    'user.token_revoked',
    'role.created',
    'role.updated',
    'role.deleted',
    'role.permissions_changed',
    'client.created',
    'client.updated',
    'client.deleted',
    'case.created',
    'case.updated',
    'case.deleted',
    'case.restored',
    'case.force_deleted',
    'case.templates_copied',
    'case.tasks_deleted',
    'case.descendants_removed',
    'task.descendants_removed',
    'case.tags_changed',
    'task.created',
    'task.updated',
    'task.moved',
    'task.deleted',
    'task.restored',
    'task.force_deleted',
    'task.assignments_changed',
    'task.copied',
    'comment.created',
    'comment.updated',
    'comment.deleted',
    'comment.restored',
    'comment.force_deleted',
    'checklist.created',
    'checklist.updated',
    'checklist.deleted',
    'checklist.reordered',
    'checklist.copied',
    'case_type.created',
    'case_type.updated',
    'case_type.deleted',
    'status.created',
    'status.updated',
    'status.deleted',
    'status.reordered',
    'tag.created',
    'tag.updated',
    'tag.deleted',
    'tag.detached',
    'template.created',
    'template.updated',
    'template.checklist_removed',
    'template.deleted',
    'template.reordered',
    'template_checklist.created',
    'template_checklist.updated',
    'template_checklist.deleted',
    'template_checklist.reordered',
    'storage.provisioned',
    'storage.retried',
    'storage.uploaded',
] as const
export const auditCategories = ['business', 'security', 'storage'] as const
export const auditSubjects = [
    'user',
    'role',
    'client',
    'case',
    'task',
    'comment',
    'checklist',
    'case_type',
    'status',
    'tag',
    'template',
    'template_checklist',
] as const

export interface AuditQuery {
    from?: string
    to?: string
    event?: (typeof auditEvents)[number]
    category?: (typeof auditCategories)[number]
    actor_id?: number
    subject_kind?: (typeof auditSubjects)[number]
    subject_id?: number
    case_code?: string
}

export type AuditValue =
    | null
    | string
    | number
    | boolean
    | AuditValue[]
    | { [key: string]: AuditValue }
export type AuditChange =
    { changed: true } | { before: AuditValue; after: AuditValue }
export interface AuditEntry {
    id: number
    event: (typeof auditEvents)[number]
    category: (typeof auditCategories)[number]
    created_at: string
    actor: {
        kind: 'user' | 'system'
        id: number | null
        origin: 'authenticated' | 'bootstrap' | 'password_recovery'
    }
    subject: { kind: (typeof auditSubjects)[number]; id: number }
    case_id: number | null
    case_code: string | null
    changes: Record<string, AuditChange>
    metadata: Record<string, AuditValue>
    operation_id: string
}

export function includesValue<T extends string>(
    values: readonly T[],
    value: unknown,
): value is T {
    return values.some((entry) => entry === value)
}
