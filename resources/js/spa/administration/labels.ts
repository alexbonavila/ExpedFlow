import type { MessageKey } from '../messages'

const permissionGroups: ReadonlyMap<string, MessageKey> = new Map(
    Object.entries({
        users: 'permissionGroupUsers',
        roles: 'permissionGroupRoles',
        statuses: 'permissionGroupStatuses',
        clients: 'permissionGroupClients',
        'expedient-types': 'permissionGroupExpedientTypes',
        expedients: 'permissionGroupExpedients',
        tasks: 'permissionGroupTasks',
        'task-templates': 'permissionGroupTaskTemplates',
        'task-checklists': 'permissionGroupTaskChecklists',
        'task-comments': 'permissionGroupTaskComments',
        tags: 'permissionGroupTags',
        kanban: 'permissionGroupKanban',
        calendar: 'permissionGroupCalendar',
        'case-files': 'permissionGroupCaseFiles',
        audit: 'permissionGroupAudit',
        incidents: 'permissionGroupIncidents',
    } as const),
)

export function permissionGroup(
    group: string,
    translate: (key: MessageKey) => string,
): string {
    const label = permissionGroups.get(group)
    return label ? translate(label) : group
}

export function roleLabel(
    name: string,
    translate: (key: MessageKey) => string,
): string {
    if (name === 'admin') return `${translate('adminRole')} (admin)`
    if (name === 'user') return `${translate('ordinaryRole')} (user)`
    return name
}

const auditSubjects: ReadonlyMap<string, MessageKey> = new Map(
    Object.entries({
        user: 'auditKindUser',
        role: 'auditKindRole',
        client: 'auditKindClient',
        case: 'auditKindCase',
        task: 'auditKindTask',
        comment: 'auditKindComment',
        checklist: 'auditKindChecklist',
        case_type: 'auditKindCaseType',
        status: 'auditKindStatus',
        tag: 'auditKindTag',
        template: 'auditKindTemplate',
        template_checklist: 'auditKindTemplateChecklist',
    } as const),
)
const auditEntities: ReadonlyMap<string, MessageKey> = new Map(
    Object.entries({
        case: 'auditKindCase',
        case_type: 'auditKindCaseType',
        checklist: 'auditKindChecklist',
        client: 'auditKindClient',
        comment: 'auditKindComment',
        role: 'auditKindRole',
        status: 'auditKindStatus',
        tag: 'auditKindTag',
        task: 'auditKindTask',
        template: 'auditKindTemplate',
        template_checklist: 'auditKindTemplateChecklist',
        user: 'auditKindUser',
        storage: 'auditStorage',
    } as const),
)
const auditActions: ReadonlyMap<string, MessageKey> = new Map(
    Object.entries({
        assignments_changed: 'auditActionAssignmentsChanged',
        checklist_removed: 'auditActionChecklistRemoved',
        copied: 'auditActionCopied',
        created: 'auditActionCreated',
        deleted: 'auditActionDeleted',
        descendants_removed: 'auditActionDescendantsRemoved',
        detached: 'auditActionDetached',
        disabled: 'auditActionDisabled',
        enabled: 'auditActionEnabled',
        force_deleted: 'auditActionForceDeleted',
        initialized: 'auditActionInitialized',
        moved: 'auditActionMoved',
        password_changed: 'auditActionPasswordChanged',
        password_recovered: 'auditActionPasswordRecovered',
        permissions_changed: 'auditActionPermissionsChanged',
        provisioned: 'auditActionProvisioned',
        reordered: 'auditActionReordered',
        restored: 'auditActionRestored',
        retried: 'auditActionRetried',
        roles_changed: 'auditActionRolesChanged',
        tags_changed: 'auditActionTagsChanged',
        tasks_deleted: 'auditActionTasksDeleted',
        templates_copied: 'auditActionTemplatesCopied',
        token_issued: 'auditActionTokenIssued',
        token_revoked: 'auditActionTokenRevoked',
        updated: 'auditActionUpdated',
        uploaded: 'auditActionUploaded',
    } as const),
)

export function auditSubjectLabel(
    subject: string,
    translate: (key: MessageKey) => string,
): string {
    const key = auditSubjects.get(subject)
    return key ? translate(key) : subject
}

export function auditEventLabel(
    event: string,
    translate: (key: MessageKey) => string,
): string {
    const [entity, action] = event.split('.')
    const subject = entity && auditEntities.get(entity)
    const verb = action && auditActions.get(action)
    return subject && verb
        ? `${translate(subject)} · ${translate(verb)}`
        : event
}
