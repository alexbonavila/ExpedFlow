<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import FeedbackPanel from '../FeedbackPanel.vue'
import { useErrorText } from '../use-error-text'

defineProps<{
    pending?: boolean
    error?: unknown
    success?: boolean
    refreshRequired?: boolean
    retry?: () => void
}>()
const { t } = useI18n()
const errorText = useErrorText()
</script>

<template>
    <FeedbackPanel
        v-if="pending"
        tone="status"
        :message="t('loadingRecords')"
    />
    <template v-else-if="error">
        <FeedbackPanel tone="error" :message="errorText(error)" />
        <p v-if="refreshRequired">{{ t('refreshBeforeRetry') }}</p>
        <button
            v-if="retry"
            type="button"
            class="btn btn-outline-primary mb-3"
            @click="retry"
        >
            {{ t(refreshRequired ? 'refreshRecords' : 'retry') }}
        </button>
    </template>
    <FeedbackPanel v-else-if="success" tone="status" :message="t('saved')" />
</template>
