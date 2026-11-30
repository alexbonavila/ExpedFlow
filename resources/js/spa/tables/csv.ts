export type CsvValue = string | number | boolean | null | undefined

export interface CsvColumn<T> {
    label: string
    value: (row: T) => CsvValue
}

export type CsvFilename =
    | 'expedflow-cases.csv'
    | 'expedflow-clients.csv'
    | 'expedflow-case-types.csv'
    | 'expedflow-tags.csv'
    | 'expedflow-users.csv'
    | 'expedflow-roles.csv'

function csvCell(value: CsvValue): string {
    if (
        value != null &&
        !['string', 'number', 'boolean'].includes(typeof value)
    )
        throw new TypeError('CSV cells must be scalar')

    const text = String(value ?? '')
    const guarded = /^(?:[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]|[\t\r\n])/u.test(text)
        ? `'${text}`
        : text
    return `"${guarded.replaceAll('"', '""')}"`
}

export function buildCsv<T>(
    rows: readonly T[],
    columns: readonly CsvColumn<T>[],
): string {
    const header = columns.map((column) => csvCell(column.label)).join(',')
    const records = rows.map((row) =>
        columns.map((column) => csvCell(column.value(row))).join(','),
    )
    return [header, ...records, ''].join('\r\n')
}

export function downloadCsv(csv: string, filename: CsvFilename): void {
    const url = URL.createObjectURL(
        new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.append(link)
    try {
        link.click()
    } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 0)
    }
}
