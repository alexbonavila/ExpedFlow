import { isObject } from '../api'
import {
    isCaseCode,
    isId,
    isTagColor,
    isTypeCode,
    type NamedRecord,
    type Timestamps,
    type Client,
    type CaseType,
    type CaseTag,
    type Tag,
    type Status,
    type CaseRecord,
    type TrashedCase,
} from './contracts'

export type Decoder<T> = (value: unknown) => T | undefined

export function resource<T>(decode: Decoder<T>): Decoder<T> {
    return (value) => (isObject(value) ? decode(value.data) : undefined)
}

export function list<T>(decode: Decoder<T>): Decoder<T[]> {
    return (value) => {
        if (!Array.isArray(value)) return
        const records: T[] = []
        for (const item of value) {
            const record = decode(item)
            if (record === undefined) return
            records.push(record)
        }
        return records
    }
}

export function uniqueList<T extends { id: number }>(
    decode: Decoder<T>,
): Decoder<T[]> {
    const decodeList = list(decode)
    return (value) => {
        const items = decodeList(value)
        if (items && new Set(items.map(({ id }) => id)).size === items.length)
            return items
    }
}

export function scoped<T extends { id: number }>(
    decode: Decoder<T>,
    id: number,
): Decoder<T> {
    return (value) => {
        const record = decode(value)
        if (record?.id === id) return record
    }
}

export function utcInstant(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value) &&
        Number.isFinite(Date.parse(value))
    )
}

function timestamps(value: Record<string, unknown>): Timestamps | undefined {
    const { created_at, updated_at } = value
    if (
        (created_at === null || utcInstant(created_at)) &&
        (updated_at === null || utcInstant(updated_at))
    ) {
        return { created_at, updated_at }
    }
}

export const named: Decoder<NamedRecord> = (value) => {
    if (isObject(value) && isId(value.id) && typeof value.name === 'string') {
        return { id: value.id, name: value.name }
    }
}

export const client: Decoder<Client> = (value) => {
    if (!isObject(value)) return
    const record = named(value)
    const dates = timestamps(value)
    if (record && dates) return { ...record, ...dates }
}

export const caseType: Decoder<CaseType> = (value) => {
    if (!isObject(value)) return
    const record = named(value)
    if (record && isTypeCode(value.code)) return { ...record, code: value.code }
}

export const caseTag: Decoder<CaseTag> = (value) => {
    if (!isObject(value)) return
    const record = named(value)
    if (record && isTagColor(value.color))
        return { ...record, color: value.color }
}

export const tag: Decoder<Tag> = (value) => {
    if (!isObject(value)) return
    const record = caseTag(value)
    const dates = timestamps(value)
    if (record && dates) return { ...record, ...dates }
}

function isPosition(value: unknown): value is number {
    return (
        typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    )
}

export const status: Decoder<Status> = (value) => {
    if (!isObject(value)) return
    const record = named(value)
    if (record && isPosition(value.position))
        return { ...record, position: value.position }
}

export function caseRecord(includeTags = false): Decoder<CaseRecord> {
    return (value) => {
        if (!isObject(value)) return
        const record = named(value)
        const dates = timestamps(value)
        const { code, description, column_position, column_version } = value
        const type = caseType(value.type)
        const requester = named(value.requester)
        const represented =
            value.represented_client === null
                ? null
                : named(value.represented_client)
        const currentStatus = status(value.status)
        if (
            !record ||
            !dates ||
            !isCaseCode(code) ||
            (description !== null && typeof description !== 'string') ||
            !type ||
            !requester ||
            represented === undefined ||
            !currentStatus ||
            type.id !== value.expedient_type_id ||
            requester.id !== value.requester_client_id ||
            (represented?.id ?? null) !== value.represented_client_id ||
            currentStatus.id !== value.status_id ||
            !isPosition(column_position) ||
            !isId(column_version)
        )
            return

        const result: CaseRecord = {
            ...record,
            ...dates,
            code,
            description,
            type,
            requester,
            represented_client: represented,
            status: currentStatus,
            column_position,
            column_version,
            expedient_type_id: type.id,
            requester_client_id: requester.id,
            represented_client_id: represented?.id ?? null,
            status_id: currentStatus.id,
        }
        if (!includeTags) return result
        const tags = list(caseTag)(value.tags)
        if (tags) return { ...result, tags }
    }
}

export function trashedCase(includeTags = false): Decoder<TrashedCase> {
    return (value) => {
        const record = caseRecord(includeTags)(value)
        if (record && isObject(value) && utcInstant(value.deleted_at)) {
            return { ...record, deleted_at: value.deleted_at }
        }
    }
}

interface BlueprintRecord extends NamedRecord, Timestamps {
    position: number
}

function blueprint(
    value: Record<string, unknown>,
): BlueprintRecord | undefined {
    const record = named(value)
    const dates = timestamps(value)
    if (record && dates && isPosition(value.position)) {
        return { ...record, ...dates, position: value.position }
    }
}

export type Template = BlueprintRecord & {
    expedient_type_id: number
    description: string | null
}
export type ChecklistItem = BlueprintRecord & { task_template_id: number }

export function template(typeId: number): Decoder<Template> {
    return (value) => {
        if (!isObject(value) || value.expedient_type_id !== typeId) return
        const record = blueprint(value)
        const description = value.description
        if (
            record &&
            (description === null || typeof description === 'string')
        ) {
            return { ...record, expedient_type_id: typeId, description }
        }
    }
}

export function checklistItem(templateId: number): Decoder<ChecklistItem> {
    return (value) => {
        if (!isObject(value) || value.task_template_id !== templateId) return
        const record = blueprint(value)
        if (record) return { ...record, task_template_id: templateId }
    }
}

export const incidentFilterOperations = [
    'samba_provision',
    'samba_retry',
    'samba_upload',
] as const
const incidentOperations = [...incidentFilterOperations, 'unknown'] as const
export const incidentFilterTypes = [
    'storage_unavailable',
    'storage_configuration_invalid',
    'storage_unsafe',
    'storage_template_missing',
    'storage_conflict',
    'storage_directory_limit',
    'storage_copy_limit',
    'storage_transfer_failed',
    'storage_busy',
    'storage_not_ready',
    'upload_name_conflict',
    'storage_admission_changed',
] as const
const storageFailures = [
    ...incidentFilterTypes,
    'storage_audit_unrecorded',
] as const
const incidentTypes = [...storageFailures, 'unknown'] as const

export interface Incident {
    id: number
    case_id: number | null
    actor_id: number | null
    case_code: string | null
    message: string
    created_at: string
    operation: (typeof incidentOperations)[number]
    type: (typeof incidentTypes)[number]
}
export type IncidentQuery = Partial<{
    case_code: string
    operation: (typeof incidentFilterOperations)[number]
    type: (typeof incidentFilterTypes)[number]
}>

export type StorageOutcome = (
    | { status: 'ready'; code: 'storage_ready' }
    | { status: 'failed'; code: (typeof storageFailures)[number] }
) & { message: string; incident_id: number | null }

export type CreatedCase = { data: CaseRecord; storage: StorageOutcome }
export type UploadSaved = {
    code: 'upload_saved'
    case_id: number
    message: string
}
export type UploadResult = UploadSaved | StorageOutcome

function includes<T>(values: readonly T[], value: unknown): value is T {
    return values.some((item) => item === value)
}

export const incident: Decoder<Incident> = (value) => {
    if (!isObject(value)) return
    const {
        id,
        case_id,
        actor_id,
        case_code,
        message,
        created_at,
        operation,
        type,
    } = value
    if (
        isId(id) &&
        (case_id === null || isId(case_id)) &&
        (actor_id === null || isId(actor_id)) &&
        (case_code === null || isCaseCode(case_code)) &&
        typeof message === 'string' &&
        utcInstant(created_at) &&
        includes(incidentOperations, operation) &&
        includes(incidentTypes, type)
    )
        return {
            id,
            case_id,
            actor_id,
            case_code,
            message,
            created_at,
            operation,
            type,
        }
}

export const storageOutcome: Decoder<StorageOutcome> = (value) => {
    if (!isObject(value)) return
    const { status, code, message, incident_id } = value
    if (
        typeof message !== 'string' ||
        (incident_id !== null && !isId(incident_id))
    )
        return
    if (status === 'ready' && code === 'storage_ready')
        return { status, code, message, incident_id }
    if (status === 'failed' && includes(storageFailures, code))
        return { status, code, message, incident_id }
}

export const createdCase: Decoder<CreatedCase> = (value) => {
    if (!isObject(value)) return
    const data = caseRecord()(value.data)
    const storage = storageOutcome(value.storage)
    if (data && storage) return { data, storage }
}

export function uploadSaved(id: number): Decoder<UploadSaved> {
    return (value) => {
        if (
            isObject(value) &&
            value.case_id === id &&
            value.code === 'upload_saved' &&
            typeof value.message === 'string'
        ) {
            return { case_id: id, code: value.code, message: value.message }
        }
    }
}
