import type { MessageKey } from '../messages'
import type { AuditQuery } from './audit-contract'
import { isIdentifier } from './transport'

const day = 86_400_000

export interface AuditFilters {
    from: string
    to: string
    event: NonNullable<AuditQuery['event']> | ''
    category: NonNullable<AuditQuery['category']> | ''
    actor_id: string
    subject_kind: NonNullable<AuditQuery['subject_kind']> | ''
    subject_id: string
    case_code: string
}

export function defaultAuditDates(now = new Date()) {
    const to = now.toISOString().slice(0, 10)
    const from = new Date(Date.parse(to) - 6 * day).toISOString().slice(0, 10)
    return { from, to }
}

function parseDate(value: string): number | undefined {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return
    const timestamp = Date.parse(`${value}T00:00:00Z`)
    if (
        Number.isFinite(timestamp) &&
        new Date(timestamp).toISOString().startsWith(value)
    )
        return timestamp
}

function parseId(value: string): number | undefined {
    if (!/^[1-9][0-9]*$/.test(value)) return
    const id = Number(value)
    if (isIdentifier(id)) return id
}

export function auditFilters(fields: AuditFilters): {
    errors: Partial<Record<keyof AuditFilters, MessageKey>>
    query?: AuditQuery
} {
    const errors: Partial<Record<keyof AuditFilters, MessageKey>> = {}
    const from = parseDate(fields.from)
    const to = parseDate(fields.to)
    const actor = parseId(fields.actor_id)
    const subject = parseId(fields.subject_id)

    if (from === undefined) errors.from = 'auditInvalidDate'
    if (to === undefined) errors.to = 'auditInvalidDate'
    if (
        from !== undefined &&
        to !== undefined &&
        (to < from || to - from > 30 * day)
    )
        errors.to = 'auditInvalidRange'
    if (fields.actor_id && actor === undefined) errors.actor_id = 'positiveId'
    if (fields.subject_kind && !fields.subject_id)
        errors.subject_id = 'auditSubjectPair'
    if (fields.subject_id && !fields.subject_kind)
        errors.subject_kind = 'auditSubjectPair'
    if (fields.subject_id && subject === undefined)
        errors.subject_id = 'positiveId'
    if (fields.case_code && !/^[0-9]{9}$/.test(fields.case_code))
        errors.case_code = 'auditInvalidCase'
    if (Object.keys(errors).length) return { errors }

    return {
        errors,
        query: {
            from: fields.from,
            to: fields.to,
            event: fields.event || undefined,
            category: fields.category || undefined,
            actor_id: actor,
            subject_kind: fields.subject_kind || undefined,
            subject_id: subject,
            case_code: fields.case_code || undefined,
        },
    }
}
