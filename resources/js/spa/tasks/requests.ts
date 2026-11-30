import { action, isObject, type RequestOptions } from '../api'
import { uniqueList } from '../boards/requests'
import { named, resource, utcInstant, type Decoder } from '../cases/decoders'
import { assignees, task, type TaskFields } from './contracts'

type TaskPath = `/tasks/${number}`
type CaseTasks = `/expedients/${number}/tasks`
export type TaskEndpoint =
    | TaskPath
    | CaseTasks
    | `${CaseTasks}/trash`
    | `${TaskPath}/${'move' | 'restore' | 'force-delete' | 'assignees' | 'assignee-candidates'}`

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
        remove: (id: number) =>
            request(
                `/tasks/${id}`,
                { method: 'DELETE' },
                action('task_deleted'),
            ),
        trash: (parent: number, signal?: AbortSignal) =>
            request(
                `/expedients/${parent}/tasks/trash`,
                { method: 'GET', signal },
                resource(
                    uniqueList((value) => {
                        const item = task(value)
                        if (
                            item?.expedient_id === parent &&
                            isObject(value) &&
                            utcInstant(value.deleted_at)
                        )
                            return { ...item, deleted_at: value.deleted_at }
                    }),
                ),
            ),
        restore: (id: number, parent: number) =>
            request(
                `/tasks/${id}/restore`,
                { method: 'POST' },
                resource(scopedTask(id, parent)),
            ),
        purge: (id: number) =>
            request(
                `/tasks/${id}/force-delete`,
                { method: 'POST' },
                action('task_force_deleted'),
            ),
        assignees: (id: number, signal?: AbortSignal) =>
            request(
                `/tasks/${id}/assignees`,
                { method: 'GET', signal },
                resource(assignees),
            ),
        candidates: (id: number, signal?: AbortSignal) =>
            request(
                `/tasks/${id}/assignee-candidates`,
                { method: 'GET', signal },
                resource(uniqueList(named)),
            ),
        assign: (id: number, userIds: number[]) =>
            request(
                `/tasks/${id}/assignees`,
                { method: 'PUT', body: { user_ids: userIds } },
                resource(assignees),
            ),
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
