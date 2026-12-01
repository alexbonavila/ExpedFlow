export function civilDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))
        return false
    const date = new Date(`${value}T00:00:00Z`)
    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    )
}
export function clockTime(
    value: unknown,
    requireSeconds = false,
): value is string {
    return (
        typeof value === 'string' &&
        /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value) &&
        (!requireSeconds || value.length === 8)
    )
}
