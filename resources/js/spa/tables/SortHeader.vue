<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{ label: string; descending?: boolean }>()
defineEmits<{ sort: [] }>()
const { t } = useI18n()
const direction = computed(() => {
    if (props.descending === undefined) return undefined
    return props.descending ? 'descending' : 'ascending'
})
const action = computed(() => {
    if (props.descending === undefined) return 'Ascending'
    return props.descending ? 'RestoreOrder' : 'Descending'
})
</script>

<template>
    <th scope="col" :aria-sort="direction">
        <button
            type="button"
            class="btn btn-link fw-bold text-start p-0"
            :aria-label="t(`phasePTable${action}`, { field: label })"
            @click="$emit('sort')"
        >
            {{ label }}
            <span aria-hidden="true">{{
                descending === undefined ? '↕' : descending ? '↓' : '↑'
            }}</span>
        </button>
    </th>
</template>
