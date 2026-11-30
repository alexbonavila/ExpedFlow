<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ pages: number }>()
const page = defineModel<number>({ required: true })
const { t, n } = useI18n()
</script>

<template>
    <nav
        v-if="pages > 1"
        :aria-label="t('pagination')"
        class="d-flex flex-wrap align-items-center gap-2 mt-3"
    >
        <button
            type="button"
            class="btn btn-outline-primary"
            :disabled="page === 1"
            @click="page--"
        >
            {{ t('previousPage') }}
        </button>
        <span aria-live="polite">{{
            t('pageCount', { page: n(page), total: n(pages) })
        }}</span>
        <button
            type="button"
            class="btn btn-outline-primary"
            :disabled="page === pages"
            @click="page++"
        >
            {{ t('nextPage') }}
        </button>
    </nav>
</template>
