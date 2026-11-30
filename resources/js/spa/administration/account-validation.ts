export function validAccountPassword(value: string): boolean {
    const length = [...value].length
    return length >= 12 && length <= 1024
}

export function validAccountEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+$/.test(value.trim())
}
