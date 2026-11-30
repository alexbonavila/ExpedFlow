import { isObject, type RequestOptions } from '../api'
import { uniqueList } from '../boards/requests'
import { resource, type Decoder } from '../cases/decoders'
import { task, type TaskFields } from './contracts'

type TaskPath = `/tasks/${number}`
type CaseTasks = `/expedients/${number}/tasks`
export type TaskEndpoint = TaskPath | CaseTasks | `${TaskPath}/move`

function scopedTask(id?: number, parent?: number, status?: number) {
    return (value: unknown) => {
        const item = task(value)
        if (
            item &&
            isObject(value) &&
            value.deleted_at === undefined &&
            (id === undefined || item.id === id) &&
            (parent === undefined || item.expedient_id === parent) &&
            (status === undefined || item.status_id === status)
        )
            return item
    }
}

export function createTaskApi(
    request: <T>(
        path: TaskEndpoint,
        options: RequestOptions,
        decoder: Decoder<T>,
    ) => Promise<T>,
) {
    return {
        list: (parent: number, signal?: AbortSignal) =>
            request(
                `/expedients/${parent}/tasks`,
                { method: 'GET', signal },
                resource(uniqueList(scopedTask(undefined, parent))),
            ),
        detail: (id: number, signal?: AbortSignal) =>
            request(
                `/tasks/${id}`,
                { method: 'GET', signal },
                resource(scopedTask(id)),
            ),
        create: (parent: number, body: TaskFields) =>
            request(
                `/expedients/${parent}/tasks`,
                { method: 'POST', body, status: 201 },
                resource(scopedTask(undefined, parent, body.status_id)),
            ),
        update: (id: number, parent: number, body: Partial<TaskFields>) =>
            request(
                `/tasks/${id}`,
                { method: 'PATCH', body },
                resource(scopedTask(id, parent, body.status_id)),
            ),
        move: (
            id: number,
            parent: number,
            statusId: number,
            position: number,
        ) =>
            request(
                `/tasks/${id}/move`,
                { method: 'POST', body: { status_id: statusId, position } },
                resource(scopedTask(id, parent, statusId)),
            ),
    }
}
