<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ pages: number; count: number }>()
const page = defineModel<number>({ required: true })
const { t } = useI18n()
</script>

<template>
    <nav
        v-if="pages > 1"
        :aria-label="t('phaseN.pages')"
        class="d-flex flex-wrap align-items-center gap-2"
    >
        <button
            type="button"
            class="btn btn-outline-secondary"
            :disabled="page <= 1"
            @click="page--"
        >
            {{ t('phaseN.previous') }}
        </button>
        <p class="mb-0" aria-live="polite">
            {{ t('phaseN.pageCount', { page, pages, count }) }}
        </p>
        <button
            type="button"
            class="btn btn-outline-secondary"
            :disabled="page >= pages"
            @click="page++"
        >
            {{ t('phaseN.next') }}
        </button>
    </nav>
</template>
