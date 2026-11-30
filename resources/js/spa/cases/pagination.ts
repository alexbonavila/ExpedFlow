import { computed, ref, watch } from 'vue'

export function paginate<T>(rows: () => readonly T[]) {
    const pageSize = 10
    const page = ref(1)
    const pages = computed(() =>
        Math.max(1, Math.ceil(rows().length / pageSize)),
    )
    watch(pages, (total) => {
        page.value = Math.min(page.value, total)
    })
    const visibleRows = computed(() => {
        const start = (page.value - 1) * pageSize
        return rows().slice(start, start + pageSize)
    })
    return { page, pages, visibleRows }
}
