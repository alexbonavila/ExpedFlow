import { describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { buildCsv } from '../resources/js/spa/tables/csv'
import { useRecordTable } from '../resources/js/spa/tables/use-record-table'

describe('record table', () => {
    it('filters and sorts the full dataset before slicing, preserves code strings and resets on identity change', async () => {
        const records = Array.from({ length: 27 }, (_, index) => ({
            id: 27 - index,
            name: index < 14 ? 'Àrea' : 'Other',
            code: String(27 - index).padStart(2, '0'),
        }))
        const owner = ref<string | undefined>('first')
        const rows = ref(records)
        const scope = effectScope()
        const table = scope.run(() =>
            useRecordTable({
                rows,
                scope: owner,
                columns: [
                    { id: 'name', value: (row) => row.name },
                    { id: 'code', value: (row) => row.code },
                ],
                pageSize: 10,
            }),
        )!
        try {
            expect(table.pages.value).toBe(3)
            expect(table.visible.value[0]?.id).toBe(27)
            expect(table.filtered.value).toHaveLength(27)
            table.page.value = 3
            expect(table.visible.value).toHaveLength(7)
            table.search.value = 'area'
            expect(table.page.value).toBe(1)
            expect(table.filtered.value).toHaveLength(14)
            table.sort('name')
            expect(table.visible.value[0]?.id).toBe(14)
            table.sort('name')
            expect(table.visible.value[0]?.id).toBe(14)
            table.sort('name')
            expect(table.visible.value[0]?.id).toBe(27)
            table.search.value = ''
            table.sort('code')
            expect(table.visible.value[0]?.code).toBe('01')
            table.pageSize.value = 25
            expect(table.visible.value).toHaveLength(25)
            table.page.value = 2
            rows.value = []
            await nextTick()
            expect(table.visible.value).toEqual([])
            expect(table.page.value).toBe(1)
            expect(table.pages.value).toBe(1)
            table.search.value = 'private search'
            owner.value = undefined
            expect(table.search.value).toBe('')
            expect(table.sorting.value).toBeUndefined()
            expect(table.pageSize.value).toBe(10)
        } finally {
            scope.stop()
        }
    })
})

describe('CSV serializer', () => {
    it('quotes allowlisted fields and protects formula prefixes in data and headers', () => {
        const values = [
            '001',
            'Élia, "Joan"\r\nbon dia',
            '\u200B =1',
            '＋1',
            '\tdata',
            '-4',
            '@call',
            null,
        ]
        expect(
            buildCsv(
                values.map((value) => ({ value, private: 'hidden' })),
                [{ label: '=Label', value: (row) => row.value }],
            ),
        ).toBe(
            '"\'=Label"\r\n"001"\r\n"Élia, ""Joan""\r\nbon dia"\r\n"\'\u200B =1"\r\n"\'＋1"\r\n"\'\tdata"\r\n"\'-4"\r\n"\'@call"\r\n""\r\n',
        )
    })
})
