import type { CaseRecord } from './contracts'

export const caseCsvColumns = [
    'code',
    'name',
    'type',
    'requester',
    'represented',
    'status',
    'created',
    'updated',
] as const

function csvCell(value: string): string {
    const guarded = /^[\s\p{Cc}\p{Cf}]*[=+\-@]/u.test(value)
        ? `'${value}`
        : value
    return `"${guarded.replaceAll('"', '""')}"`
}

export function buildCaseCsv(
    records: readonly CaseRecord[],
    label: (column: (typeof caseCsvColumns)[number]) => string,
): string {
    const rows = records.map((row) => [
        row.code,
        row.name,
        row.type.name,
        row.requester.name,
        row.represented_client?.name ?? '',
        row.status.name,
        row.created_at ?? '',
        row.updated_at ?? '',
    ])
    return (
        [caseCsvColumns.map(label), ...rows]
            .map((row) => row.map(csvCell).join(','))
            .join('\r\n') + '\r\n'
    )
}

export function downloadCaseCsv(csv: string): void {
    const url = URL.createObjectURL(
        new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'expedflow-cases.csv'
    document.body.append(link)
    try {
        link.click()
    } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 0)
    }
}
