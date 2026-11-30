<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import SubmitButton from './SubmitButton.vue'

defineProps<{ label: string; pending: boolean; disabled?: boolean }>()
const emit = defineEmits<{ cancel: [] }>()
const { t } = useI18n()
</script>

<template>
    <div class="expedflow-actions">
        <SubmitButton
            :label="label"
            :pending-label="t('saving')"
            :pending="pending"
            :disabled="disabled"
        />
        <button
            type="button"
            class="btn btn-outline-secondary"
            :disabled="pending"
            @click="emit('cancel')"
        >
            {{ t('cancel') }}
        </button>
    </div>
</template>
