import { isObject } from '../api'
import { isId } from '../cases/contracts'
import { named, status, utcInstant } from '../cases/decoders'
import { uniqueList } from '../boards/requests'

export interface TaskFields {
    name: string
    description: string | null
    status_id: number
    scheduled_date: string | null
    scheduled_time: string | null
}

export function civilDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))
        return false
    const date = new Date(`${value}T00:00:00Z`)
    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    )
}
export function clockTime(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)
    )
}
export function position(value: unknown): value is number {
    return (
        typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    )
}
export function optionalInstant(value: unknown): value is string | null {
    return value === null || utcInstant(value)
}
export function assignee(value: unknown) {
    const person = named(value)
    if (person && isObject(value) && typeof value.active === 'boolean')
        return { ...person, active: value.active }
}
export const assignees = uniqueList(assignee)
export function task(value: unknown) {
    if (!isObject(value)) return
    const info = named(value)
    const column = status(value.status)
    const members = assignees(value.assignees)
    const {
        expedient_id,
        status_id,
        description,
        scheduled_date,
        scheduled_time,
        created_at,
        updated_at,
    } = value
    if (
        !info ||
        !column ||
        column.id !== status_id ||
        !members ||
        !isId(expedient_id) ||
        !position(value.position) ||
        (description !== null && typeof description !== 'string') ||
        (scheduled_date !== null && !civilDate(scheduled_date)) ||
        (scheduled_time !== null &&
            (!scheduled_date ||
                !clockTime(scheduled_time) ||
                scheduled_time.length !== 8)) ||
        !optionalInstant(created_at) ||
        !optionalInstant(updated_at)
    )
        return
    return {
        ...info,
        expedient_id,
        status_id: column.id,
        status: column,
        description,
        scheduled_date,
        scheduled_time,
        position: value.position,
        assignees: members,
        created_at,
        updated_at,
    }
}
export type Task = NonNullable<ReturnType<typeof task>>
export const taskReadGrants = ['expedients.view', 'tasks.view']
export const taskCreateGrants = ['expedients.view', 'tasks.create']
export const trashGrants = ['tasks.restore', 'tasks.force-delete']
export const taskRoute = {
    trash: 'task-trash',
    board: 'task-board',
    detail: 'task-detail',
    create: 'task-create',
} as const
