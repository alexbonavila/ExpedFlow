import { describe, expect, it, vi } from 'vitest'
import { ApiError, createApiClient } from '../resources/js/spa/api'
import {
    caseRecord,
    trashedCase,
    type Decoder,
} from '../resources/js/spa/cases/decoders'
import {
    createCasesApi,
    type CaseEndpoint,
    type CaseRequestOptions,
} from '../resources/js/spa/cases/requests'

const fields = {
    name: 'Example',
    expedient_type_id: 2,
    requester_client_id: 3,
    status_id: 4,
}
const record = {
    id: 1,
    code: '202600105',
    ...fields,
    description: null,
    represented_client_id: null,
    represented_client: null,
    type: { id: 2, name: 'Type', code: '05' },
    requester: { id: 3, name: 'Client' },
    status: { id: 4, name: 'Status', position: 0 },
    column_position: 0,
    column_version: 1,
    created_at: null,
    updated_at: null,
}
const failure = {
    status: 'failed',
    code: 'storage_unavailable',
    message: 'Unavailable',
    incident_id: 7,
}

function transport(response: unknown, status = 200) {
    const calls: {
        endpoint: CaseEndpoint
        options: CaseRequestOptions<unknown>
    }[] = []
    async function request<T>(
        endpoint: CaseEndpoint,
        options: CaseRequestOptions<T>,
        decode: Decoder<T>,
    ) {
        calls.push({ endpoint, options })
        if (response instanceof Error) throw response
        if (status !== options.status) {
            const alternative = options.decodeError?.(response, status)
            if (alternative !== undefined) return alternative
            throw new ApiError('http', status)
        }
        const result = decode(response)
        if (result === undefined) throw new ApiError('malformed', status)
        return result
    }
    return { calls, api: createCasesApi(request) }
}

describe('Phase N case endpoints', () => {
    it('encodes server filters without changing literal search or projection semantics', async () => {
        const { api, calls } = transport({ data: [{ ...record, tags: [] }] })
        const signal = new AbortController().signal
        const rows = await api.activeCases(
            {
                q: '%_! À',
                direction: 'desc',
                sort: 'name',
                tag_ids: [7, 3],
                status_id: 4,
                include: 'tags',
            },
            signal,
        )
        expect(rows[0].tags).toEqual([])
        expect(calls[0]).toMatchObject({
            endpoint: '/expedients',
            options: { method: 'GET', status: 200, signal },
        })
        const query = calls[0].options.query
        expect(query?.get('q')).toBe('%_! À')
        expect(query?.get('status_id')).toBe('4')
        expect(query?.getAll('tag_ids[]')).toEqual(['7', '3'])
        expect(() => api.activeCases({ tag_ids: [] })).toThrow(ApiError)
        expect(() => api.activeCases({ tag_ids: [7, 7] })).toThrow(ApiError)
        expect(() => api.detail(9007199254740992)).toThrow(ApiError)
        expect(calls).toHaveLength(1)
    })

    it('rejects malformed or wrong-scope records and drops unexpected fields', async () => {
        const { api } = transport({ data: record })
        await expect(api.detail(2)).rejects.toMatchObject({ kind: 'malformed' })
        await expect(api.detail(1, { include: 'tags' })).rejects.toMatchObject({
            kind: 'malformed',
        })
        expect(
            caseRecord()({ ...record, storage_path: 'private', tags: [] }),
        ).toEqual(record)
        expect(
            caseRecord()({ ...record, id: 9007199254740992 }),
        ).toBeUndefined()
        expect(caseRecord()({ ...record, status_id: 9 })).toBeUndefined()
        expect(trashedCase()(record)).toBeUndefined()
        expect(
            trashedCase()({
                ...record,
                deleted_at: '2026-11-30T07:55:00.000000Z',
            })?.code,
        ).toBe(record.code)
    })

    it('keeps storage separate from the committed 201 creation and restricts payload keys', async () => {
        const { api, calls } = transport(
            { data: record, storage: failure },
            201,
        )
        const input = {
            ...fields,
            copy_template: true as const,
            template_status_id: 4,
            code: 'unsupported',
            tag_ids: [1],
        }
        await expect(api.create(input)).resolves.toEqual({
            data: record,
            storage: failure,
        })
        expect(calls[0]).toMatchObject({
            endpoint: '/expedients',
            options: { method: 'POST', status: 201 },
        })
        expect(JSON.parse(JSON.stringify(calls[0].options.body))).toEqual({
            ...fields,
            copy_template: true,
            template_status_id: 4,
        })
        await api.create(fields)
        expect(JSON.parse(JSON.stringify(calls[1].options.body))).toEqual(
            fields,
        )
    })

    it('preserves explicit null in PATCH and excludes template and immutable fields', async () => {
        const { api, calls } = transport({ data: record })
        const input = {
            represented_client_id: null,
            copy_template: true,
            code: 'unsupported',
        }
        await api.update(1, input)
        expect(calls[0]).toMatchObject({
            endpoint: '/expedients/1',
            options: { method: 'PATCH', status: 200 },
        })
        expect(JSON.parse(JSON.stringify(calls[0].options.body))).toEqual({
            represented_client_id: null,
        })
    })

    it('validates action-specific acknowledgments and complete membership', async () => {
        await expect(
            transport({ code: 'tag_deleted', message: 'Deleted' }).api.remove(
                1,
            ),
        ).rejects.toMatchObject({ kind: 'malformed' })
        const { api, calls } = transport({ data: { tag_ids: [] } })
        await expect(api.replaceTags(1, [])).resolves.toEqual([])
        expect(calls[0]).toMatchObject({
            endpoint: '/expedients/1/tags',
            options: { method: 'PUT', body: { tag_ids: [] } },
        })
        await expect(api.replaceTags(1, [1])).rejects.toMatchObject({
            kind: 'malformed',
        })
        expect(() => api.replaceTags(1, [1, 1])).toThrow(ApiError)
    })

    it('distinguishes acknowledged storage failures from generic HTTP failures', async () => {
        await expect(
            transport(failure, 503).api.retryStorage(1),
        ).resolves.toEqual(failure)
        await expect(
            transport(
                { ...failure, code: 'storage_busy' },
                409,
            ).api.retryStorage(1),
        ).resolves.toMatchObject({ code: 'storage_busy' })
        await expect(
            transport(
                { code: 'unavailable', message: 'Unavailable' },
                503,
            ).api.retryStorage(1),
        ).rejects.toMatchObject({ status: 503 })
        await expect(
            transport(failure, 403).api.retryStorage(1),
        ).rejects.toMatchObject({ status: 403 })
    })

    it('sends one multipart file and requires the right 201 acknowledgment', async () => {
        const file = new File(['sample'], 'sample.pdf', {
            type: 'application/pdf',
        })
        const { api, calls } = transport(
            { code: 'upload_saved', case_id: 1, message: 'Saved' },
            201,
        )
        await expect(api.upload(1, file)).resolves.toMatchObject({ case_id: 1 })
        expect(calls[0]).toMatchObject({
            endpoint: '/expedients/1/uploads',
            options: { method: 'POST', status: 201 },
        })
        expect(Array.from(calls[0].options.multipart?.entries() ?? [])).toEqual(
            [['file', file]],
        )
        expect(calls[0].options.body).toBeUndefined()
        await expect(api.upload(2, file)).rejects.toMatchObject({
            kind: 'malformed',
        })
    })

    it.each(['network', 'csrf', 'forbidden', 'rateLimited'] as const)(
        'propagates %s without replay',
        async (kind) => {
            const error = new ApiError(kind)
            const { api, calls } = transport(error)
            await expect(api.create(fields)).rejects.toBe(error)
            expect(calls).toHaveLength(1)
        },
    )
})

it('uses the shared session transport for a multipart write and typed storage errors', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
    const api = createApiClient(
        () => 'ca',
        fetch,
        () => 'XSRF-TOKEN=synthetic%3D',
    )
    const file = new File(['sample'], 'sample.pdf', { type: 'application/pdf' })
    fetch.mockResolvedValueOnce(
        Response.json(
            { code: 'upload_saved', message: 'Saved', case_id: 5 },
            { status: 201 },
        ),
    )
    await expect(api.cases.upload(5, file)).resolves.toMatchObject({
        code: 'upload_saved',
        case_id: 5,
    })
    const [path, init] = fetch.mock.calls[0]
    expect(path).toBe('/api/v1/expedients/5/uploads')
    expect(init).toMatchObject({
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
    })
    const headers = new Headers(init?.headers)
    expect(headers.get('Content-Type')).toBeNull()
    expect(headers.get('Accept-Language')).toBe('ca')
    expect(headers.get('X-XSRF-TOKEN')).toBe('synthetic=')
    expect(init?.body).toBeInstanceOf(FormData)
    expect((init?.body as FormData).get('file')).toEqual(file)
    fetch.mockResolvedValueOnce(Response.json(failure, { status: 503 }))
    await expect(api.cases.retryStorage(5)).resolves.toEqual(failure)
    fetch.mockResolvedValueOnce(
        Response.json(
            { code: 'service_unavailable', message: 'Unavailable' },
            { status: 503 },
        ),
    )
    await expect(api.cases.retryStorage(5)).rejects.toMatchObject({
        kind: 'server',
        status: 503,
    })
    fetch.mockResolvedValueOnce(new Response('too large', { status: 413 }))
    await expect(api.cases.upload(5, file)).rejects.toMatchObject({
        kind: 'payloadTooLarge',
        status: 413,
    })
    expect(fetch).toHaveBeenCalledTimes(4)
})
