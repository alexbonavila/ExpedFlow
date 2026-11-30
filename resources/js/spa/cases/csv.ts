import { buildCsv, downloadCsv, type CsvValue } from '../tables/csv'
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

const values: Record<
    (typeof caseCsvColumns)[number],
    (row: CaseRecord) => CsvValue
> = {
    code: (row) => row.code,
    name: (row) => row.name,
    type: (row) => row.type.name,
    requester: (row) => row.requester.name,
    represented: (row) => row.represented_client?.name,
    status: (row) => row.status.name,
    created: (row) => row.created_at,
    updated: (row) => row.updated_at,
}

export function describeCaseCsv(
    label: (column: (typeof caseCsvColumns)[number]) => string,
) {
    return caseCsvColumns.map((column) => ({
        label: label(column),
        value: values[column],
    }))
}

export function buildCaseCsv(
    records: readonly CaseRecord[],
    label: (column: (typeof caseCsvColumns)[number]) => string,
): string {
    return buildCsv(records, describeCaseCsv(label))
}

export function downloadCaseCsv(csv: string): void {
    downloadCsv(csv, 'expedflow-cases.csv')
}
