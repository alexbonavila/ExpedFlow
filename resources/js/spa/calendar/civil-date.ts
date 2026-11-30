export interface CalendarRange {
    from: string
    to: string
}

export function isCivilDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))
        return false
    const [year, month, day] = value.split('-').map(Number)
    const date = new Date(Date.UTC(year!, month! - 1, day))
    return date.getUTCMonth() + 1 === month && date.getUTCDate() === day
}

export function isCivilTime(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value)
    )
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
    if (!isCivilDate(from) || !isCivilDate(exclusive) || from >= exclusive)
        return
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
