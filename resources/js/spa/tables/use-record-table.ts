import {
    columnFilteringFeature,
    createFilteredRowModel,
    createPaginatedRowModel,
    createSortedRowModel,
    globalFilteringFeature,
    rowPaginationFeature,
    rowSortingFeature,
    tableFeatures,
    useTable,
    type ColumnDef,
    type FilterFn,
} from '@tanstack/vue-table'
import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue'

const features = tableFeatures({
    columnFilteringFeature,
    globalFilteringFeature,
    filteredRowModel: createFilteredRowModel(),
    rowSortingFeature,
    sortedRowModel: createSortedRowModel(),
    rowPaginationFeature,
    paginatedRowModel: createPaginatedRowModel(),
})

const tieBreak = 'record-id-tie-break'

type TableValue = string | number | boolean | null | undefined

export interface RecordColumn<T> {
    id: string
    value: (row: T) => TableValue
    search?: boolean
}

type Input<T> = MaybeRefOrGetter<T>

function normalize(text: string, locale: string) {
    return text
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLocaleLowerCase(locale)
}

export function useRecordTable<T extends { id: number }>(options: {
    rows: Input<readonly T[] | undefined>
    scope: Input<string | undefined>
    columns?: Input<readonly RecordColumn<T>[]>
    locale?: Input<string>
    pageSize: number
    initialSort?: string
}) {
    const locale = computed(() => toValue(options.locale) ?? 'en')
    const collator = computed(
        () => new Intl.Collator(locale.value, { sensitivity: 'base' }),
    )
    const data = computed(() => {
        // Changing locale invalidates the row model's cached comparisons.
        const language = locale.value
        const rows = toValue(options.rows)
        return language && toValue(options.scope) && rows ? [...rows] : []
    })
    const columns = computed<ColumnDef<typeof features, T>[]>(() => [
        ...(toValue(options.columns) ?? []).map(
            (column): ColumnDef<typeof features, T> => ({
                id: column.id,
                accessorFn: (row) => column.value(row) ?? undefined,
                enableGlobalFilter: column.search !== false,
                sortUndefined: 'last',
                sortFn: (left, right) => {
                    const a = column.value(left.original)
                    const b = column.value(right.original)
                    if (typeof a === 'number' && typeof b === 'number')
                        return a - b
                    if (typeof a === 'boolean' && typeof b === 'boolean')
                        return Number(a) - Number(b)
                    return collator.value.compare(
                        String(a ?? ''),
                        String(b ?? ''),
                    )
                },
            }),
        ),
        {
            id: tieBreak,
            accessorFn: (row) => row.id,
            enableGlobalFilter: false,
            sortFn: (left, right) => left.original.id - right.original.id,
        },
    ])
    const defaultSorting = options.initialSort
        ? [
              { id: options.initialSort, desc: false },
              { id: tieBreak, desc: false },
          ]
        : []
    const globalFilter: FilterFn<typeof features, T> = (
        row,
        column,
        query: unknown,
    ) =>
        normalize(String(row.getValue(column) ?? ''), locale.value).includes(
            String(query),
        )
    globalFilter.resolveFilterValue = (query: unknown) =>
        normalize(String(query).trim(), locale.value)
    const table = useTable<typeof features, T>({
        features,
        data,
        columns,
        getRowId: (row) => String(row.id),
        getColumnCanGlobalFilter: () => true,
        globalFilterFn: globalFilter,
        autoResetPageIndex: false,
        initialState: {
            sorting: defaultSorting,
            pagination: { pageIndex: 0, pageSize: options.pageSize },
        },
    })
    const search = computed({
        get: (): string => String(table.atoms.globalFilter.get() ?? ''),
        set: (value: string) => {
            table.setGlobalFilter(value)
            table.setPageIndex(0)
        },
    })
    const page = computed({
        get: () => table.atoms.pagination.get().pageIndex + 1,
        set: (value: number) => table.setPageIndex(value - 1),
    })
    const pageSize = computed({
        get: () => table.atoms.pagination.get().pageSize,
        set: (value: number) => {
            table.setPagination({ pageSize: value, pageIndex: 0 })
        },
    })
    const pages = computed(() => Math.max(1, table.getPageCount()))
    const visible = computed(() =>
        table.getRowModel().rows.map((row) => row.original),
    )
    const filtered = computed(() =>
        table.getPrePaginatedRowModel().rows.map((row) => row.original),
    )
    const sorting = computed(() => table.atoms.sorting.get()[0])

    function clearSort() {
        table.setSorting(defaultSorting)
        table.setPageIndex(0)
    }

    function sort(column: string) {
        const current = sorting.value
        if (current?.id === column && current.desc) {
            clearSort()
            return
        }
        table.setSorting([
            { id: column, desc: current?.id === column },
            { id: tieBreak, desc: false },
        ])
        table.setPageIndex(0)
    }

    watch(data, () => table.setPageIndex(0), { flush: 'sync' })
    watch(
        () => toValue(options.scope),
        () => table.reset(),
        { flush: 'sync' },
    )

    return {
        search,
        page,
        pageSize,
        pages,
        visible,
        filtered,
        sorting,
        sort,
        clearSort,
    }
}
