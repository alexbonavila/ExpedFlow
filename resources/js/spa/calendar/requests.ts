import { inject, type InjectionKey } from 'vue'
import { ApiError, isObject } from '../api'
import { isCaseCode, isId } from '../cases/contracts'
import { list, resource, type Decoder } from '../cases/decoders'
import { isCivilDate, isCivilTime, type CalendarRange } from './civil-date'

export const calendarPermissions = [
    'expedients.view',
    'tasks.view',
    'calendar.view',
] as const
export type CalendarEndpoint = '/calendar/tasks'
export type CalendarRequest = <T>(
    endpoint: CalendarEndpoint,
    options: {
        method: 'GET'
        status: 200
        query: URLSearchParams
        signal?: AbortSignal
    },
    decode: Decoder<T>,
) => Promise<T>

export interface CalendarTask {
    id: number
    expedient_id: number
    expedient_code: string
    expedient_name: string
    name: string
    scheduled_date: string
    scheduled_time: string | null
    all_day: boolean
}

function hasText(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0
}

const task: Decoder<CalendarTask> = (value) => {
    if (!isObject(value)) return
    const {
        id,
        expedient_id,
        expedient_code,
        expedient_name,
        name,
        scheduled_date,
        scheduled_time,
        all_day,
    } = value
    if (
        isId(id) &&
        isId(expedient_id) &&
        isCaseCode(expedient_code) &&
        hasText(expedient_name) &&
        hasText(name) &&
        isCivilDate(scheduled_date) &&
        (scheduled_time === null || isCivilTime(scheduled_time)) &&
        all_day === (scheduled_time === null)
    ) {
        return {
            id,
            expedient_id,
            expedient_code,
            expedient_name,
            name,
            scheduled_date,
            scheduled_time,
            all_day,
        }
    }
}

function decodeCalendar(range: CalendarRange): Decoder<CalendarTask[]> {
    const decode = resource(list(task))
    return (value) => {
        const tasks = decode(value)
        if (!tasks || new Set(tasks.map(({ id }) => id)).size !== tasks.length)
            return
        if (
            tasks.every(
                ({ scheduled_date }) =>
                    scheduled_date >= range.from && scheduled_date <= range.to,
            )
        )
            return tasks
    }
}

export function createCalendarApi(request: CalendarRequest) {
    return {
        list(range: CalendarRange, signal?: AbortSignal) {
            const { from, to } = range
            if (!isCivilDate(from) || !isCivilDate(to) || from > to)
                throw new ApiError('badRequest')
            return request(
                '/calendar/tasks',
                {
                    method: 'GET',
                    status: 200,
                    query: new URLSearchParams({ from, to }),
                    signal,
                },
                decodeCalendar({ from, to }),
            )
        },
    }
}

export const calendarApiKey: InjectionKey<
    ReturnType<typeof createCalendarApi>
> = Symbol('Calendar API')

export function useCalendarApi() {
    const api = inject(calendarApiKey)
    if (!api) throw new Error('Calendar API was not provided')
    return api
}
