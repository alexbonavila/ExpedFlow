import {
    auditCategories,
    auditEvents,
    auditSubjects,
    includesValue,
    type AuditChange,
    type AuditEntry,
    type AuditQuery,
    type AuditValue,
} from './audit-contract'
import {
    action,
    ApiError,
    isObject,
    isStringList,
    type RequestOptions,
} from '../api'
import { isLocale, type Locale } from '../locale'

type UserPath = `/users/${number}`
type RolePath = `/roles/${number}`
type StatusPath = `/statuses/${number}`
type TemplateCollection = `/expedient-types/${number}/task-templates`
type TemplatePath = `${TemplateCollection}/${number}`
type ChecklistPath = `${TemplatePath}/checklist`

export type AdministrationPath =
    | '/users'
    | UserPath
    | `${UserPath}/${'enable' | 'disable' | 'password' | 'authorization' | 'roles'}`
    | '/roles'
    | RolePath
    | `${RolePath}/permissions`
    | '/permissions'
    | '/statuses'
    | StatusPath
    | '/statuses/order'
    | '/expedient-types'
    | TemplateCollection
    | TemplatePath
    | `${TemplateCollection}/order`
    | ChecklistPath
    | `${ChecklistPath}/order`
    | `${ChecklistPath}/${number}`
    | '/audit'
    | `/audit/${number}`

type Decoder<T> = (value: unknown) => T | undefined
type Request = <T>(
    endpoint: AdministrationPath,
    options: RequestOptions,
    decode: Decoder<T>,
) => Promise<T>

export interface NamedRecord {
    id: number
    name: string
}
export interface UserRecord extends NamedRecord {
    email: string
    locale: Locale
    active: boolean
}
export interface RoleRecord extends NamedRecord {
    permissions: string[]
}
export interface UserAuthorization {
    roles: NamedRecord[]
    permissions: string[]
}
export interface PermissionRecord {
    key: string
    group: string
    label: string
    description: string
    restricted: boolean
}
export interface OrderedRecord extends NamedRecord {
    position: number
}
export interface CaseType extends NamedRecord {
    code: string
}
interface BlueprintRecord extends OrderedRecord {
    created_at: string | null
    updated_at: string | null
}
export interface TemplateRecord extends BlueprintRecord {
    expedient_type_id: number
    description: string | null
}
export interface ChecklistRecord extends BlueprintRecord {
    task_template_id: number
}

export interface UserQuery {
    q?: string
    sort?: 'id' | 'name' | 'email'
    direction?: 'asc' | 'desc'
    active?: '1' | '0'
}
export type UserProfile = Pick<UserRecord, 'name' | 'email' | 'locale'>
export type UserCreate = Omit<UserProfile, 'locale'> & {
    password: string
    locale?: Locale
}
export interface TemplateInput {
    name: string
    description?: string | null
}

export function isIdentifier(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function identifier(value: number): number {
    if (!isIdentifier(value)) throw new ApiError('badRequest')
    return value
}

function completeIds(values: readonly number[]): number[] {
    if (new Set(values).size !== values.length) throw new ApiError('badRequest')
    return values.map(identifier)
}

function decodedList<T>(value: unknown, decode: Decoder<T>): T[] | undefined {
    if (!Array.isArray(value)) return
    const result: T[] = []
    for (const item of value) {
        const decoded = decode(item)
        if (decoded === undefined) return
        result.push(decoded)
    }
    return result
}

function resource<T>(decode: Decoder<T>): Decoder<T> {
    return (value) => (isObject(value) ? decode(value.data) : undefined)
}

function collection<T>(decode: Decoder<T>): Decoder<T[]> {
    return resource((value) => decodedList(value, decode))
}

function scoped<T extends { id: number }>(
    decode: Decoder<T>,
    id: number,
): Decoder<T> {
    return (value) => {
        const record = decode(value)
        return record?.id === id ? record : undefined
    }
}

function named(value: unknown): NamedRecord | undefined {
    if (
        isObject(value) &&
        isIdentifier(value.id) &&
        typeof value.name === 'string'
    ) {
        return { id: value.id, name: value.name }
    }
}

function user(value: unknown): UserRecord | undefined {
    const record = named(value)
    if (
        record &&
        isObject(value) &&
        typeof value.email === 'string' &&
        isLocale(value.locale) &&
        typeof value.active === 'boolean'
    ) {
        return {
            ...record,
            email: value.email,
            locale: value.locale,
            active: value.active,
        }
    }
}

function role(value: unknown): RoleRecord | undefined {
    const record = named(value)
    if (record && isObject(value) && isStringList(value.permissions)) {
        return { ...record, permissions: value.permissions }
    }
}

function authorization(value: unknown): UserAuthorization | undefined {
    if (!isObject(value) || !isStringList(value.permissions)) return
    const roles = decodedList(value.roles, named)
    if (roles) return { roles, permissions: value.permissions }
}

function permission(value: unknown): PermissionRecord | undefined {
    if (!isObject(value)) return
    const { key, group, label, description, restricted } = value
    if (
        typeof key === 'string' &&
        typeof group === 'string' &&
        typeof label === 'string' &&
        typeof description === 'string' &&
        typeof restricted === 'boolean'
    ) {
        return { key, group, label, description, restricted }
    }
}

function ordered(value: unknown): OrderedRecord | undefined {
    const record = named(value)
    if (
        record &&
        isObject(value) &&
        typeof value.position === 'number' &&
        Number.isSafeInteger(value.position) &&
        value.position >= 0
    ) {
        return { ...record, position: value.position }
    }
}

function caseType(value: unknown): CaseType | undefined {
    const record = named(value)
    if (
        record &&
        isObject(value) &&
        typeof value.code === 'string' &&
        /^[0-9]{2}$/.test(value.code)
    ) {
        return { ...record, code: value.code }
    }
}

function utcDate(value: unknown): value is string | null {
    return (
        value === null ||
        (typeof value === 'string' &&
            value.endsWith('Z') &&
            Number.isFinite(Date.parse(value)))
    )
}

function blueprint(value: unknown): BlueprintRecord | undefined {
    const record = ordered(value)
    if (
        record &&
        isObject(value) &&
        utcDate(value.created_at) &&
        utcDate(value.updated_at)
    ) {
        return {
            ...record,
            created_at: value.created_at,
            updated_at: value.updated_at,
        }
    }
}

function template(typeId: number): Decoder<TemplateRecord> {
    return (value) => {
        const record = blueprint(value)
        if (
            record &&
            isObject(value) &&
            value.expedient_type_id === typeId &&
            (value.description === null ||
                typeof value.description === 'string')
        ) {
            return {
                ...record,
                expedient_type_id: typeId,
                description: value.description,
            }
        }
    }
}

function checklistItem(templateId: number): Decoder<ChecklistRecord> {
    return (value) => {
        const record = blueprint(value)
        if (
            record &&
            isObject(value) &&
            value.task_template_id === templateId
        ) {
            return { ...record, task_template_id: templateId }
        }
    }
}

function auditValue(value: unknown): value is AuditValue {
    if (
        value === null ||
        typeof value === 'string' ||
        typeof value === 'boolean'
    )
        return true
    if (typeof value === 'number') return Number.isFinite(value)
    if (Array.isArray(value)) return value.every(auditValue)
    return isObject(value) && Object.values(value).every(auditValue)
}

function audit(value: unknown): AuditEntry | undefined {
    if (!isObject(value)) return
    const {
        id,
        event,
        category,
        created_at,
        actor,
        subject,
        case_id,
        case_code,
        changes,
        metadata,
        operation_id,
    } = value
    if (
        !isIdentifier(id) ||
        !includesValue(auditEvents, event) ||
        !includesValue(auditCategories, category) ||
        created_at === null ||
        !utcDate(created_at) ||
        !isObject(actor) ||
        !isObject(subject) ||
        !isIdentifier(subject.id) ||
        !includesValue(auditSubjects, subject.kind) ||
        (case_id !== null && !isIdentifier(case_id)) ||
        (case_code !== null &&
            (typeof case_code !== 'string' || !/^[0-9]{9}$/.test(case_code))) ||
        (case_id === null) !== (case_code === null) ||
        !isObject(changes) ||
        !isObject(metadata) ||
        !auditValue(metadata) ||
        typeof operation_id !== 'string' ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(operation_id)
    )
        return

    let auditActor: AuditEntry['actor']
    if (
        actor.kind === 'system' &&
        actor.id === null &&
        actor.origin === 'bootstrap'
    ) {
        auditActor = { kind: 'system', id: null, origin: 'bootstrap' }
    } else if (
        actor.kind === 'user' &&
        isIdentifier(actor.id) &&
        (actor.origin === 'authenticated' ||
            actor.origin === 'password_recovery')
    ) {
        auditActor = { kind: actor.kind, id: actor.id, origin: actor.origin }
    } else return

    const pairs: [string, AuditChange][] = []
    for (const [field, change] of Object.entries(changes)) {
        if (!isObject(change)) return
        if (change.changed === true && Object.keys(change).length === 1)
            pairs.push([field, { changed: true }])
        else if (
            Object.keys(change).length === 2 &&
            auditValue(change.before) &&
            auditValue(change.after)
        ) {
            pairs.push([field, { before: change.before, after: change.after }])
        } else return
    }
    return {
        id,
        event,
        category,
        created_at,
        actor: auditActor,
        subject: { kind: subject.kind, id: subject.id },
        case_id,
        case_code,
        changes: Object.fromEntries(pairs),
        metadata,
        operation_id,
    }
}

function searchParams(query: object): URLSearchParams {
    return new URLSearchParams(
        Object.entries(query).flatMap(([key, value]: [string, unknown]) =>
            typeof value === 'string' || typeof value === 'number'
                ? [[key, String(value)]]
                : [],
        ),
    )
}

function usersPath(id: number): UserPath {
    return `/users/${identifier(id)}`
}
function rolesPath(id: number): RolePath {
    return `/roles/${identifier(id)}`
}
function statusesPath(id: number): StatusPath {
    return `/statuses/${identifier(id)}`
}
function templatesPath(typeId: number): TemplateCollection {
    return `/expedient-types/${identifier(typeId)}/task-templates`
}
function templatePath(typeId: number, id: number): TemplatePath {
    return `${templatesPath(typeId)}/${identifier(id)}`
}
function checklistPath(typeId: number, id: number): ChecklistPath {
    return `${templatePath(typeId, id)}/checklist`
}

export function administration(request: Request) {
    const get = <T>(
        path: AdministrationPath,
        decode: Decoder<T>,
        signal?: AbortSignal,
        query?: object,
    ) =>
        request(
            path,
            { method: 'GET', signal, query: query && searchParams(query) },
            decode,
        )
    const write = <T>(
        path: AdministrationPath,
        method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
        decode: Decoder<T>,
        body?: object,
        status?: 201,
    ) => request(path, { method, body, status }, decode)

    return {
        auditEntries: (query: AuditQuery = {}, signal?: AbortSignal) =>
            get('/audit', collection(audit), signal, query),
        auditEntry: (id: number, signal?: AbortSignal) =>
            get(
                `/audit/${identifier(id)}`,
                resource(scoped(audit, id)),
                signal,
            ),
        users: (query: UserQuery = {}, signal?: AbortSignal) =>
            get('/users', collection(user), signal, query),
        user: (id: number, signal?: AbortSignal) =>
            get(usersPath(id), resource(scoped(user, id)), signal),
        createUser: (body: UserCreate) =>
            write('/users', 'POST', resource(user), body, 201),
        updateUser: (id: number, body: Partial<UserProfile>) =>
            write(usersPath(id), 'PATCH', resource(scoped(user, id)), body),
        setUserActive: (id: number, active: boolean) =>
            write(
                `${usersPath(id)}/${active ? 'enable' : 'disable'}`,
                'POST',
                resource(scoped(user, id)),
            ),
        replacePassword: (
            id: number,
            password: string,
            password_confirmation: string,
        ) =>
            write(
                `${usersPath(id)}/password`,
                'PATCH',
                action('password_replaced'),
                { password, password_confirmation },
            ),
        userAuthorization: (id: number, signal?: AbortSignal) =>
            get(
                `${usersPath(id)}/authorization`,
                resource(authorization),
                signal,
            ),
        replaceUserRoles: (id: number, ids: readonly number[]) =>
            write(`${usersPath(id)}/roles`, 'PUT', resource(authorization), {
                role_ids: completeIds(ids),
            }),
        roles: (signal?: AbortSignal) =>
            get('/roles', collection(role), signal),
        role: (id: number, signal?: AbortSignal) =>
            get(rolesPath(id), resource(scoped(role, id)), signal),
        permissions: (signal?: AbortSignal) =>
            get('/permissions', collection(permission), signal),
        createRole: (name: string, permissions: readonly string[]) =>
            write('/roles', 'POST', resource(role), { name, permissions }, 201),
        renameRole: (id: number, name: string) =>
            write(rolesPath(id), 'PATCH', resource(scoped(role, id)), { name }),
        replaceRolePermissions: (id: number, permissions: readonly string[]) =>
            write(
                `${rolesPath(id)}/permissions`,
                'PUT',
                resource(scoped(role, id)),
                { permissions },
            ),
        deleteRole: (id: number) =>
            write(rolesPath(id), 'DELETE', action('role_deleted')),
        statuses: (signal?: AbortSignal) =>
            get('/statuses', collection(ordered), signal),
        status: (id: number, signal?: AbortSignal) =>
            get(statusesPath(id), resource(scoped(ordered, id)), signal),
        createStatus: (name: string) =>
            write('/statuses', 'POST', resource(ordered), { name }, 201),
        renameStatus: (id: number, name: string) =>
            write(statusesPath(id), 'PATCH', resource(scoped(ordered, id)), {
                name,
            }),
        deleteStatus: (id: number) =>
            write(statusesPath(id), 'DELETE', action('status_deleted')),
        orderStatuses: (ids: readonly number[]) =>
            write('/statuses/order', 'PUT', collection(ordered), {
                status_ids: completeIds(ids),
            }),
        caseTypes: (signal?: AbortSignal) =>
            get('/expedient-types', collection(caseType), signal),
        templates: (typeId: number, signal?: AbortSignal) =>
            get(templatesPath(typeId), collection(template(typeId)), signal),
        template: (typeId: number, id: number, signal?: AbortSignal) =>
            get(
                templatePath(typeId, id),
                resource(scoped(template(typeId), id)),
                signal,
            ),
        createTemplate: (typeId: number, body: TemplateInput) =>
            write(
                templatesPath(typeId),
                'POST',
                resource(template(typeId)),
                body,
                201,
            ),
        updateTemplate: (
            typeId: number,
            id: number,
            body: Partial<TemplateInput>,
        ) =>
            write(
                templatePath(typeId, id),
                'PATCH',
                resource(scoped(template(typeId), id)),
                body,
            ),
        deleteTemplate: (typeId: number, id: number) =>
            write(
                templatePath(typeId, id),
                'DELETE',
                action('template_deleted'),
            ),
        orderTemplates: (typeId: number, ids: readonly number[]) =>
            write(
                `${templatesPath(typeId)}/order`,
                'PUT',
                collection(template(typeId)),
                { template_ids: completeIds(ids) },
            ),
        checklist: (typeId: number, templateId: number, signal?: AbortSignal) =>
            get(
                checklistPath(typeId, templateId),
                collection(checklistItem(templateId)),
                signal,
            ),
        checklistItem: (
            typeId: number,
            templateId: number,
            id: number,
            signal?: AbortSignal,
        ) =>
            get(
                `${checklistPath(typeId, templateId)}/${identifier(id)}`,
                resource(scoped(checklistItem(templateId), id)),
                signal,
            ),
        createChecklistItem: (
            typeId: number,
            templateId: number,
            name: string,
        ) =>
            write(
                checklistPath(typeId, templateId),
                'POST',
                resource(checklistItem(templateId)),
                { name },
                201,
            ),
        renameChecklistItem: (
            typeId: number,
            templateId: number,
            id: number,
            name: string,
        ) =>
            write(
                `${checklistPath(typeId, templateId)}/${identifier(id)}`,
                'PATCH',
                resource(scoped(checklistItem(templateId), id)),
                { name },
            ),
        deleteChecklistItem: (typeId: number, templateId: number, id: number) =>
            write(
                `${checklistPath(typeId, templateId)}/${identifier(id)}`,
                'DELETE',
                action('template_item_deleted'),
            ),
        orderChecklist: (
            typeId: number,
            templateId: number,
            ids: readonly number[],
        ) =>
            write(
                `${checklistPath(typeId, templateId)}/order`,
                'PUT',
                collection(checklistItem(templateId)),
                { item_ids: completeIds(ids) },
            ),
    }
}
