export const access = {
    clients: ['clients.view', 'clients.manage'],
    types: ['expedient-types.view', 'expedient-types.manage'],
    tags: ['tags.view', 'tags.manage'],
    cases: 'expedients.view',
    create: 'expedients.create',
    update: 'expedients.update',
    remove: 'expedients.delete',
    restore: 'expedients.restore',
    purge: 'expedients.force-delete',
    tagAssociation: 'tags.associate',
    statuses: 'statuses.view',
    templates: ['expedient-types.view', 'task-templates.view'],
    templateCopy: [
        'expedients.view',
        'expedient-types.view',
        'task-templates.view',
        'tasks.create',
    ],
    checklistCopy: ['tasks.view', 'task-checklists.manage'],
    storage: ['expedients.view', 'case-files.upload'],
    incidents: 'incidents.view',
} as const

export const caseRoutes = {
    clients: '/app/clients',
    types: '/app/case-types',
    tags: '/app/tags',
    cases: '/app/cases',
    create: '/app/cases/new',
    detail: '/app/cases/:id([1-9][0-9]*)',
    edit: '/app/cases/:id([1-9][0-9]*)/edit',
    trash: '/app/cases/trash',
    trashed: '/app/cases/trash/:id([1-9][0-9]*)',
    incidents: '/app/incidents',
    incident: '/app/incidents/:id([1-9][0-9]*)',
} as const

export interface NamedRecord {
    id: number
    name: string
}

export interface Timestamps {
    created_at: string | null
    updated_at: string | null
}

export interface Client extends NamedRecord, Timestamps {}
export interface CaseType extends NamedRecord {
    code: string
}
export interface CaseTag extends NamedRecord {
    color: string
}
export interface Tag extends CaseTag, Timestamps {}
export interface Status extends NamedRecord {
    position: number
}

export interface CaseFields {
    name: string
    description?: string | null
    expedient_type_id: number
    requester_client_id: number
    represented_client_id?: number | null
    status_id: number
}

export type CaseCreate = CaseFields &
    (
        | { copy_template?: false; template_status_id?: never }
        | { copy_template: true; template_status_id: number }
    )
export type CaseUpdate = Partial<CaseFields>

export interface CaseRecord extends Required<CaseFields>, Timestamps {
    id: number
    code: string
    type: CaseType
    requester: NamedRecord
    represented_client: NamedRecord | null
    status: Status
    column_position: number
    column_version: number
    tags?: CaseTag[]
}

export interface TrashedCase extends CaseRecord {
    deleted_at: string
}

export type Catalog = 'clients' | 'types' | 'tags'
export type Direction = 'asc' | 'desc'
export type CatalogSort = 'name' | 'id'
export interface CatalogQuery<Sort extends string = CatalogSort> {
    q?: string
    sort?: Sort
    direction?: Direction
}

export interface CaseProjection {
    include?: 'tags'
}
export interface CaseQuery
    extends
        CaseProjection,
        CatalogQuery<'code' | 'name' | 'created_at' | 'column_position'> {
    status_id?: number
    expedient_type_id?: number
    requester_client_id?: number
    represented_client_id?: number
    tag_ids?: readonly number[]
}

export function isId(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function parseId(value: unknown): number | undefined {
    if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return
    const id = Number(value)
    return isId(id) ? id : undefined
}

export function isTypeCode(value: unknown): value is string {
    return typeof value === 'string' && /^[0-9]{2}$/.test(value)
}

export function isCaseCode(value: unknown): value is string {
    return typeof value === 'string' && /^[0-9]{9}$/.test(value)
}

export function isTagColor(value: unknown): value is string {
    return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
}

export function hasEvery(
    permissions: readonly string[],
    required: readonly string[],
): boolean {
    return required.every((permission) => permissions.includes(permission))
}

export const caseRouteNames = {
    clients: 'phase-n-clients',
    types: 'phase-n-types',
    tags: 'phase-n-tags',
    cases: 'phase-n-cases',
    create: 'phase-n-case-create',
    detail: 'phase-n-case-detail',
    edit: 'phase-n-case-edit',
    trash: 'phase-n-case-trash',
    trashed: 'phase-n-case-trashed',
    incidents: 'phase-n-incidents',
    incident: 'phase-n-incident',
} as const

export function canReadTrash(can: (permission: string) => boolean): boolean {
    return can(access.restore) || can(access.purge)
}
