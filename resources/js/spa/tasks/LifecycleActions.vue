<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import ConfirmAction from '../administration/ConfirmAction.vue'

export type LifecycleAction = 'remove' | 'restore' | 'purge'
defineProps<{
    actions: readonly LifecycleAction[]
    pending: boolean
    disabled: boolean
    prompt?: string
}>()
const emit = defineEmits<{ apply: [LifecycleAction] }>()
const { t } = useI18n()
const selected = ref<LifecycleAction>()
const controls = useTemplateRef('controls')
function cancel() {
    const action = selected.value
    selected.value = undefined
    void nextTick(() => {
        const buttons = controls.value?.querySelectorAll('button') ?? []
        Array.from(buttons)
            .find((button) => button.dataset.action === action)
            ?.focus()
    })
}
function apply(action: LifecycleAction) {
    emit('apply', action)
    selected.value = undefined
}
</script>
<template>
    <ConfirmAction
        v-if="selected"
        :prompt="
            selected === 'purge' && prompt
                ? prompt
                : t(`phaseO.${selected}Prompt`)
        "
        :label="t(`phaseO.${selected}`)"
        :pending="pending"
        :disabled="disabled"
        :destructive="selected !== 'restore'"
        @cancel="cancel"
        @confirm="apply(selected)"
    />
    <div v-else ref="controls" class="expedflow-actions">
        <button
            v-for="action in actions"
            :key="action"
            type="button"
            class="btn"
            :class="
                action === 'restore'
                    ? 'btn-outline-primary'
                    : 'btn-outline-danger'
            "
            :data-action="action"
            :disabled="disabled"
            @click="selected = action"
        >
            {{ t(`phaseO.${action}`) }}
        </button>
    </div>
</template>
