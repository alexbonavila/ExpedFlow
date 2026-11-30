import { isObject, type RequestOptions } from '../api'
import { isCaseCode, isId } from '../cases/contracts'
import { list, named, resource, status, type Decoder } from '../cases/decoders'

type PreferencePath = `/expedients/${number}/preferences`
type MovePath = `/expedients/${number}/move`
export type BoardEndpoint = '/expedients/board' | PreferencePath | MovePath

export function uniqueList<T extends { id: number }>(
    decode: Decoder<T>,
): Decoder<T[]> {
    return (value) => {
        const items = list(decode)(value)
        if (items && new Set(items.map(({ id }) => id)).size === items.length)
            return items
    }
}

function entry(value: unknown) {
    const item = named(value)
    if (
        item &&
        isObject(value) &&
        isCaseCode(value.code) &&
        typeof value.hidden === 'boolean'
    )
        return { ...item, code: value.code, hidden: value.hidden }
}
const columns = uniqueList((value) => {
    const column = status(value)
    if (!column || !isObject(value)) return
    const cards = uniqueList(entry)(value.expedients)
    if (cards) return { ...column, cards }
})
const board: Decoder<NonNullable<ReturnType<typeof columns>>> = (value) => {
    const result = columns(value)
    if (!result) return
    const ids = result.flatMap(({ cards }) => cards.map(({ id }) => id))
    if (new Set(ids).size === ids.length) return result
}

function preference(id: number) {
    return (value: unknown) => {
        if (
            !isObject(value) ||
            value.expedient_id !== id ||
            (value.position !== null && !isId(value.position)) ||
            typeof value.hidden !== 'boolean'
        )
            return
        return {
            expedient_id: id,
            position: value.position,
            hidden: value.hidden,
        }
    }
}

export function createBoardApi(
    request: <T>(
        path: BoardEndpoint,
        options: RequestOptions,
        decoder: Decoder<T>,
    ) => Promise<T>,
) {
    return {
        list: (signal?: AbortSignal) =>
            request(
                '/expedients/board',
                { method: 'GET', signal },
                resource(board),
            ),
        preference: (id: number, signal?: AbortSignal) =>
            request(
                `/expedients/${id}/preferences`,
                { method: 'GET', signal },
                resource(preference(id)),
            ),
        hide: (id: number, hidden: boolean) =>
            request(
                `/expedients/${id}/preferences`,
                { method: 'PATCH', body: { hidden } },
                resource(preference(id)),
            ),
        move: (id: number, statusId: number, position: number) =>
            request(
                `/expedients/${id}/move`,
                {
                    method: 'POST',
                    body: { status_id: statusId, position },
                },
                resource((value) => {
                    const result = preference(id)(value)
                    if (
                        result &&
                        result.position !== null &&
                        isObject(value) &&
                        value.status_id === statusId
                    )
                        return { ...result, status_id: statusId }
                }),
            ),
    }
}
