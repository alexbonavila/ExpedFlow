import { action, ApiError, isObject } from '../api'
import {
    isId,
    type CaseCreate,
    type CaseUpdate,
    type CaseProjection,
    type CaseQuery,
    type CatalogQuery,
} from './contracts'
import {
    caseRecord,
    caseTag,
    caseType,
    checklistItem,
    client,
    createdCase,
    incident,
    list,
    resource,
    scoped,
    status,
    storageOutcome,
    tag,
    template,
    trashedCase,
    uploadSaved,
    type Decoder,
    type IncidentQuery,
    type StorageOutcome,
    type UploadResult,
} from './decoders'

type CasePath = `/expedients/${number}`
type TypePath = `/expedient-types/${number}`
type CatalogPath = '/clients' | '/expedient-types' | '/tags'

export type CaseEndpoint =
    | CatalogPath
    | `${CatalogPath}/${number}`
    | '/statuses'
    | `/statuses/${number}`
    | `${TypePath}/task-templates`
    | `${TypePath}/task-templates/${number}/checklist`
    | '/expedients'
    | CasePath
    | '/expedients/trash'
    | `/expedients/trash/${number}`
    | `${CasePath}/${'restore' | 'force-delete' | 'tags' | 'storage/retry' | 'uploads'}`
    | '/incidents'
    | `/incidents/${number}`

export interface CaseRequestOptions<T> {
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
    status: 200 | 201
    query?: URLSearchParams
    body?: object
    multipart?: FormData
    signal?: AbortSignal
    decodeError?: (value: unknown, status: number) => T | undefined
}

export type CaseRequest = <T>(
    endpoint: CaseEndpoint,
    options: CaseRequestOptions<T>,
    decode: Decoder<T>,
) => Promise<T>

function id(value: number): number {
    if (!isId(value)) throw new ApiError('badRequest')
    return value
}

function completeIds(ids: readonly number[]): number[] {
    if (new Set(ids).size !== ids.length) throw new ApiError('badRequest')
    return ids.map(id)
}

function params(
    query: Record<string, string | number | undefined>,
): URLSearchParams {
    const result = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== '') result.set(key, String(value))
    }
    return result
}

function catalogParams({
    q,
    sort,
    direction,
}: CatalogQuery<string>): URLSearchParams {
    return params({ q, sort, direction })
}

function filterId(value: number | undefined): number | undefined {
    return value === undefined ? undefined : id(value)
}

function caseParams(query: CaseQuery): URLSearchParams {
    const result = catalogParams(query)
    const {
        include,
        status_id,
        expedient_type_id,
        requester_client_id,
        represented_client_id,
        tag_ids,
    } = query
    for (const [key, value] of params({
        include,
        status_id: filterId(status_id),
        expedient_type_id: filterId(expedient_type_id),
        requester_client_id: filterId(requester_client_id),
        represented_client_id: filterId(represented_client_id),
    }))
        result.set(key, value)
    if (tag_ids !== undefined) {
        if (tag_ids.length < 1 || tag_ids.length > 100)
            throw new ApiError('badRequest')
        for (const tagId of completeIds(tag_ids))
            result.append('tag_ids[]', String(tagId))
    }
    return result
}

function caseFields(input: CaseUpdate): CaseUpdate {
    const {
        name,
        description,
        expedient_type_id,
        requester_client_id,
        represented_client_id,
        status_id,
    } = input
    return {
        name,
        description,
        expedient_type_id: filterId(expedient_type_id),
        requester_client_id: filterId(requester_client_id),
        represented_client_id:
            represented_client_id === null
                ? null
                : filterId(represented_client_id),
        status_id: filterId(status_id),
    }
}

function createBody(input: CaseCreate): object {
    const fields = caseFields(input)
    return input.copy_template
        ? {
              ...fields,
              copy_template: true,
              template_status_id: id(input.template_status_id),
          }
        : fields
}

function membership(value: unknown): number[] | undefined {
    if (
        !isObject(value) ||
        !Array.isArray(value.tag_ids) ||
        !value.tag_ids.every(isId)
    )
        return
    if (new Set(value.tag_ids).size === value.tag_ids.length)
        return value.tag_ids
}

function failedStorage(
    value: unknown,
    httpStatus: number,
): StorageOutcome | undefined {
    if (httpStatus !== 409 && httpStatus !== 503) return
    const outcome = storageOutcome(value)
    if (outcome?.status === 'failed') return outcome
}

function casePath(caseId: number): CasePath {
    return `/expedients/${id(caseId)}`
}
function typePath(typeId: number): TypePath {
    return `/expedient-types/${id(typeId)}`
}

export function createCasesApi(request: CaseRequest) {
    const read = <T>(
        path: CaseEndpoint,
        decode: Decoder<T>,
        signal?: AbortSignal,
        query?: URLSearchParams,
    ) => request(path, { method: 'GET', status: 200, signal, query }, decode)
    const write = <T>(
        path: CaseEndpoint,
        method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
        decode: Decoder<T>,
        body?: object,
        status: 200 | 201 = 200,
    ) => request(path, { method, status, body }, decode)
    const catalog = <T extends { id: number }>(
        path: CatalogPath,
        decode: Decoder<T>,
        deleted: string,
    ) => ({
        list: (query: CatalogQuery<string> = {}, signal?: AbortSignal) =>
            read(path, resource(list(decode)), signal, catalogParams(query)),
        detail: (recordId: number, signal?: AbortSignal) =>
            read(
                `${path}/${id(recordId)}`,
                resource(scoped(decode, recordId)),
                signal,
            ),
        remove: (recordId: number) =>
            write(`${path}/${id(recordId)}`, 'DELETE', action(deleted)),
    })

    return {
        clients: {
            ...catalog('/clients', client, 'client_deleted'),
            create: (name: string) =>
                write('/clients', 'POST', resource(client), { name }, 201),
            update: (clientId: number, name: string) =>
                write(
                    `/clients/${id(clientId)}`,
                    'PATCH',
                    resource(scoped(client, clientId)),
                    { name },
                ),
        },
        types: {
            ...catalog('/expedient-types', caseType, 'type_deleted'),
            create: (name: string, code: string) =>
                write(
                    '/expedient-types',
                    'POST',
                    resource(caseType),
                    { name, code },
                    201,
                ),
            update: (typeId: number, name: string) =>
                write(
                    typePath(typeId),
                    'PATCH',
                    resource(scoped(caseType, typeId)),
                    { name },
                ),
        },
        tags: {
            ...catalog('/tags', tag, 'tag_deleted'),
            create: (name: string, color: string) =>
                write('/tags', 'POST', resource(tag), { name, color }, 201),
            update: (tagId: number, input: { name?: string; color?: string }) =>
                write(
                    `/tags/${id(tagId)}`,
                    'PATCH',
                    resource(scoped(tag, tagId)),
                    { name: input.name, color: input.color },
                ),
        },
        statuses: (signal?: AbortSignal) =>
            read('/statuses', resource(list(status)), signal),
        status: (statusId: number, signal?: AbortSignal) =>
            read(
                `/statuses/${id(statusId)}`,
                resource(scoped(status, statusId)),
                signal,
            ),
        templates: (typeId: number, signal?: AbortSignal) =>
            read(
                `${typePath(typeId)}/task-templates`,
                resource(list(template(typeId))),
                signal,
            ),
        checklist: (typeId: number, templateId: number, signal?: AbortSignal) =>
            read(
                `${typePath(typeId)}/task-templates/${id(templateId)}/checklist`,
                resource(list(checklistItem(templateId))),
                signal,
            ),
        activeCases: (query: CaseQuery = {}, signal?: AbortSignal) =>
            read(
                '/expedients',
                resource(list(caseRecord(query.include === 'tags'))),
                signal,
                caseParams(query),
            ),
        detail: (
            caseId: number,
            query: CaseProjection = {},
            signal?: AbortSignal,
        ) =>
            read(
                casePath(caseId),
                resource(scoped(caseRecord(query.include === 'tags'), caseId)),
                signal,
                params({ include: query.include }),
            ),
        create: (input: CaseCreate) =>
            write('/expedients', 'POST', createdCase, createBody(input), 201),
        update: (caseId: number, input: CaseUpdate) =>
            write(
                casePath(caseId),
                'PATCH',
                resource(scoped(caseRecord(), caseId)),
                caseFields(input),
            ),
        remove: (caseId: number) =>
            write(casePath(caseId), 'DELETE', action('case_deleted')),
        trash: (query: CaseQuery = {}, signal?: AbortSignal) =>
            read(
                '/expedients/trash',
                resource(list(trashedCase(query.include === 'tags'))),
                signal,
                caseParams(query),
            ),
        trashed: (
            caseId: number,
            query: CaseProjection = {},
            signal?: AbortSignal,
        ) =>
            read(
                `/expedients/trash/${id(caseId)}`,
                resource(scoped(trashedCase(query.include === 'tags'), caseId)),
                signal,
                params({ include: query.include }),
            ),
        restore: (caseId: number) =>
            write(
                `${casePath(caseId)}/restore`,
                'POST',
                resource(scoped(caseRecord(), caseId)),
            ),
        purge: (caseId: number) =>
            write(
                `${casePath(caseId)}/force-delete`,
                'POST',
                action('case_force_deleted'),
            ),
        caseTags: (caseId: number, signal?: AbortSignal) =>
            read(`${casePath(caseId)}/tags`, resource(list(caseTag)), signal),
        replaceTags: (caseId: number, ids: readonly number[]) => {
            const tag_ids = completeIds(ids)
            return write(
                `${casePath(caseId)}/tags`,
                'PUT',
                resource((value) => {
                    const confirmed = membership(value)
                    if (
                        confirmed?.length === tag_ids.length &&
                        confirmed.every((tagId) => tag_ids.includes(tagId))
                    )
                        return confirmed
                }),
                { tag_ids },
            )
        },
        retryStorage: (caseId: number) =>
            request(
                `${casePath(caseId)}/storage/retry`,
                { method: 'POST', status: 200, decodeError: failedStorage },
                (value) => {
                    const outcome = storageOutcome(value)
                    if (outcome?.status === 'ready') return outcome
                },
            ),
        upload: (caseId: number, file: File) => {
            const multipart = new FormData()
            multipart.append('file', file)
            return request<UploadResult>(
                `${casePath(caseId)}/uploads`,
                {
                    method: 'POST',
                    status: 201,
                    multipart,
                    decodeError: failedStorage,
                },
                uploadSaved(caseId),
            )
        },
        incidents: (
            { case_code, operation, type }: IncidentQuery = {},
            signal?: AbortSignal,
        ) =>
            read(
                '/incidents',
                resource(list(incident)),
                signal,
                params({ case_code, operation, type }),
            ),
        incident: (incidentId: number, signal?: AbortSignal) =>
            read(
                `/incidents/${id(incidentId)}`,
                resource(scoped(incident, incidentId)),
                signal,
            ),
    }
}

export type CasesApi = ReturnType<typeof createCasesApi>
