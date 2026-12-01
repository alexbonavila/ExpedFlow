import { civilDate } from '../civil-schedule'

export { civilDate as isCivilDate } from '../civil-schedule'

export interface CalendarRange {
    from: string
    to: string
}

function formatDate(year: number, month: number, day: number): string {
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function localCivilToday(now = new Date()): string {
    return formatDate(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

export function inclusiveVisibleRange(
    start: string,
    end: string,
): CalendarRange | undefined {
    const from = start.split('T')[0]
    const exclusive = end.split('T')[0]
    if (!civilDate(from) || !civilDate(exclusive) || from >= exclusive) return
    const [year, month, day] = exclusive.split('-').map(Number)
    const previous = new Date(Date.UTC(year!, month! - 1, day! - 1))
    return {
        from,
        to: formatDate(
            previous.getUTCFullYear(),
            previous.getUTCMonth() + 1,
            previous.getUTCDate(),
        ),
    }
}
