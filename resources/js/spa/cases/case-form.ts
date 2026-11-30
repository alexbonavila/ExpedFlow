import {
    isId,
    type CaseCreate,
    type CaseFields,
    type CaseRecord,
    type CaseUpdate,
} from './contracts'

export type ChoiceField =
    | 'expedient_type_id'
    | 'requester_client_id'
    | 'represented_client_id'
    | 'status_id'
export interface CaseDraft {
    name: string
    description: string
    expedient_type_id?: number
    requester_client_id?: number
    represented_client_id: number | null
    status_id?: number
    copy_template: boolean
    template_status_id?: number
}
export type CaseIssues = Partial<Record<keyof CaseDraft, string>>

export function draftFrom(entry?: CaseRecord): CaseDraft {
    return {
        name: entry?.name ?? '',
        description: entry?.description ?? '',
        expedient_type_id: entry?.expedient_type_id,
        requester_client_id: entry?.requester_client_id,
        represented_client_id: entry?.represented_client_id ?? null,
        status_id: entry?.status_id,
        copy_template: false,
        template_status_id: undefined,
    }
}

export function validateDraft(draft: CaseDraft, editing: boolean): CaseIssues {
    const errors: CaseIssues = {}
    const length = [...draft.name.trim()].length
    if (length === 0 || length > 255) errors.name = 'nameInvalid'
    if (new TextEncoder().encode(draft.description).length > 65_535)
        errors.description = 'descriptionLimit'
    for (const key of [
        'expedient_type_id',
        'requester_client_id',
        'status_id',
    ] as const) {
        if (!isId(draft[key])) errors[key] = 'requiredChoice'
    }
    if (
        draft.represented_client_id !== null &&
        draft.represented_client_id === draft.requester_client_id
    ) {
        errors.represented_client_id = 'distinctClients'
    }
    if (!editing && draft.copy_template && !isId(draft.template_status_id))
        errors.template_status_id = 'requiredChoice'
    return errors
}

function fields(draft: CaseDraft): CaseFields | undefined {
    const {
        expedient_type_id,
        requester_client_id,
        represented_client_id,
        status_id,
    } = draft
    if (
        !isId(expedient_type_id) ||
        !isId(requester_client_id) ||
        !isId(status_id)
    )
        return
    return {
        name: draft.name.trim(),
        description: draft.description === '' ? null : draft.description,
        expedient_type_id,
        requester_client_id,
        represented_client_id,
        status_id,
    }
}

export function createPayload(draft: CaseDraft): CaseCreate | undefined {
    const values = fields(draft)
    if (!values) return
    if (!draft.copy_template) return values
    if (isId(draft.template_status_id))
        return {
            ...values,
            copy_template: true,
            template_status_id: draft.template_status_id,
        }
}

export function updatePayload(draft: CaseDraft, entry: CaseRecord): CaseUpdate {
    const values = fields(draft)
    if (!values) return {}
    const originalDescription =
        entry.description === '' ? null : entry.description
    return {
        ...(values.name !== entry.name && { name: values.name }),
        ...(values.description !== originalDescription && {
            description: values.description,
        }),
        ...(values.expedient_type_id !== entry.expedient_type_id && {
            expedient_type_id: values.expedient_type_id,
        }),
        ...(values.requester_client_id !== entry.requester_client_id && {
            requester_client_id: values.requester_client_id,
        }),
        ...(values.represented_client_id !== entry.represented_client_id && {
            represented_client_id: values.represented_client_id,
        }),
        ...(values.status_id !== entry.status_id && {
            status_id: values.status_id,
        }),
    }
}
