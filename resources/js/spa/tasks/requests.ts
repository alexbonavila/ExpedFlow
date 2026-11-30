import { action, isObject, type RequestOptions } from '../api'
import { isId } from '../cases/contracts'
import { uniqueList } from '../boards/requests'
import { named, resource, utcInstant, type Decoder } from '../cases/decoders'
import {
    assignees,
    optionalInstant,
    position,
    task,
    type TaskFields,
} from './contracts'

type TaskPath = `/tasks/${number}`
type Checklist = `${TaskPath}/checklist`
type ItemPath = `${Checklist}/${number}`
type Comments = `${TaskPath}/comments`
type CommentPath = `${Comments}/${number}`
type CaseTasks = `/expedients/${number}/tasks`
export type TaskEndpoint =
    | TaskPath
    | Checklist
    | ItemPath
    | `${Checklist}/order`
    | Comments
    | `${Comments}/trash`
    | CommentPath
    | `${CommentPath}/${'restore' | 'force-delete'}`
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

function comment(taskId: number, trashed = false, expectedId?: number) {
    return (value: unknown) => {
        if (!isObject(value)) return
        const {
            id,
            task_id,
            author,
            author_user_id,
            body,
            created_at,
            updated_at,
            deleted_at,
        } = value
        if (
            !isId(id) ||
            (expectedId !== undefined && id !== expectedId) ||
            task_id !== taskId ||
            !isId(author_user_id) ||
            !isObject(author) ||
            author.id !== author_user_id ||
            (author.name !== null && typeof author.name !== 'string') ||
            typeof body !== 'string' ||
            !optionalInstant(created_at) ||
            !optionalInstant(updated_at) ||
            (trashed ? !utcInstant(deleted_at) : deleted_at !== undefined)
        )
            return
        return {
            id,
            task_id: taskId,
            author: { id: author_user_id, name: author.name },
            body,
            created_at,
            updated_at,
        }
    }
}

function checklistItem(taskId: number, expectedId?: number) {
    return (value: unknown) => {
        const item = named(value)
        if (
            !item ||
            !isObject(value) ||
            value.task_id !== taskId ||
            (expectedId !== undefined && expectedId !== item.id) ||
            typeof value.completed !== 'boolean' ||
            !position(value.position) ||
            !optionalInstant(value.created_at) ||
            !optionalInstant(value.updated_at)
        )
            return
        return {
            ...item,
            task_id: taskId,
            completed: value.completed,
            position: value.position,
            created_at: value.created_at,
            updated_at: value.updated_at,
        }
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
        checklist: (id: number, signal?: AbortSignal) =>
            request(
                `/tasks/${id}/checklist`,
                { method: 'GET', signal },
                resource(uniqueList(checklistItem(id))),
            ),
        addItem: (id: number, name: string) =>
            request(
                `/tasks/${id}/checklist`,
                { method: 'POST', body: { name }, status: 201 },
                resource(checklistItem(id)),
            ),
        updateItem: (
            id: number,
            itemId: number,
            body: { name?: string; completed?: boolean },
        ) =>
            request(
                `/tasks/${id}/checklist/${itemId}`,
                { method: 'PATCH', body },
                resource(checklistItem(id, itemId)),
            ),
        removeItem: (id: number, itemId: number) =>
            request(
                `/tasks/${id}/checklist/${itemId}`,
                { method: 'DELETE' },
                action('task_checklist_deleted'),
            ),
        orderItems: (id: number, itemIds: number[]) =>
            request(
                `/tasks/${id}/checklist/order`,
                { method: 'PUT', body: { item_ids: itemIds } },
                resource((value) => {
                    const items = uniqueList(checklistItem(id))(value)
                    if (
                        items?.length === itemIds.length &&
                        items.every((item, index) => item.id === itemIds[index])
                    )
                        return items
                }),
            ),
        comments: (id: number, trashed: boolean, signal?: AbortSignal) =>
            request(
                trashed
                    ? `/tasks/${id}/comments/trash`
                    : `/tasks/${id}/comments`,
                { method: 'GET', signal },
                resource(uniqueList(comment(id, trashed))),
            ),
        addComment: (id: number, body: string) =>
            request(
                `/tasks/${id}/comments`,
                { method: 'POST', body: { body }, status: 201 },
                resource(comment(id)),
            ),
        editComment: (id: number, commentId: number, body: string) =>
            request(
                `/tasks/${id}/comments/${commentId}`,
                { method: 'PATCH', body: { body } },
                resource(comment(id, false, commentId)),
            ),
        removeComment: (id: number, commentId: number) =>
            request(
                `/tasks/${id}/comments/${commentId}`,
                { method: 'DELETE' },
                action('task_comment_deleted'),
            ),
        restoreComment: (id: number, commentId: number) =>
            request(
                `/tasks/${id}/comments/${commentId}/restore`,
                { method: 'POST' },
                resource(comment(id, false, commentId)),
            ),
        purgeComment: (id: number, commentId: number) =>
            request(
                `/tasks/${id}/comments/${commentId}/force-delete`,
                { method: 'POST' },
                action('task_comment_force_deleted'),
            ),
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
