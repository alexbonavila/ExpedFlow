<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps<{
    prompt: string
    pending: boolean
    disabled?: boolean
    label?: string
    destructive?: boolean
}>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const { t } = useI18n()
const cancel = useTemplateRef('cancel')
onMounted(() => cancel.value?.focus())
</script>

<template>
    <div class="expedflow-confirmation" role="group" :aria-label="prompt">
        <p>{{ prompt }}</p>
        <div class="expedflow-actions">
            <button
                ref="cancel"
                type="button"
                class="btn btn-outline-secondary"
                :disabled="pending"
                @click="emit('cancel')"
            >
                {{ t('cancel') }}
            </button>
            <button
                type="button"
                class="btn"
                :class="destructive ? 'btn-danger' : 'btn-primary'"
                :disabled="pending || disabled"
                @click="emit('confirm')"
            >
                {{ pending ? t('saving') : (label ?? t('confirm')) }}
            </button>
        </div>
        <slot />
    </div>
</template>
