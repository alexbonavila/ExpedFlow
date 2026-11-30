import type { NamedRecord } from './transport'

export function moveRecord<T extends NamedRecord>(
    records: readonly T[],
    id: number,
    step: -1 | 1,
): T[] | undefined {
    const index = records.findIndex((record) => record.id === id)
    const position = index + step
    if (index === -1 || position < 0 || position >= records.length) return
    const result = [...records]
    const record = result.splice(index, 1)[0]
    if (!record) return
    result.splice(position, 0, record)
    return result
}
