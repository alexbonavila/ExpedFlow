<script setup lang="ts">
import { onMounted, useId, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps<{ prompt: string; pending: boolean; disabled?: boolean }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const { t } = useI18n()
const promptId = useId()
const cancel = useTemplateRef('cancel')
onMounted(() => cancel.value?.focus())
</script>

<template>
    <div
        class="border border-secondary rounded p-3"
        role="group"
        :aria-labelledby="promptId"
    >
        <p :id="promptId">{{ prompt }}</p>
        <div class="d-flex flex-wrap gap-2">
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
                class="btn btn-primary"
                :disabled="pending || disabled"
                @click="emit('confirm')"
            >
                {{ t(pending ? 'saving' : 'confirm') }}
            </button>
        </div>
    </div>
</template>
