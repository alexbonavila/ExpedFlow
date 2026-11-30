import { computed, ref, watch, type Ref } from 'vue'

export function usePagination<T>(
    records: Ref<readonly T[] | undefined>,
    size = 15,
) {
    const page = ref(1)
    const pages = computed(() =>
        Math.max(1, Math.ceil((records.value?.length ?? 0) / size)),
    )
    const visible = computed(
        () =>
            records.value?.slice((page.value - 1) * size, page.value * size) ??
            [],
    )
    watch(records, () => {
        page.value = 1
    })
    return { page, pages, visible }
}
