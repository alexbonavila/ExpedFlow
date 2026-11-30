<script setup lang="ts" generic="T">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { buildCsv, downloadCsv, type CsvColumn, type CsvFilename } from './csv'

const props = defineProps<{
    rows: readonly T[]
    columns: readonly CsvColumn<T>[]
    filename: CsvFilename
    ready: () => boolean
    label?: string
}>()
const { t } = useI18n()
const available = computed(() => props.ready() && props.rows.length > 0)

function download() {
    if (!available.value) return
    downloadCsv(buildCsv(props.rows, props.columns), props.filename)
}
</script>

<template>
    <button
        type="button"
        class="btn btn-outline-secondary align-self-start mb-2"
        :disabled="!available"
        @click="download"
    >
        {{ label ?? t('phasePTableExport') }}
    </button>
</template>
