<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '../api'
import ConfirmAction from '../administration/ConfirmAction.vue'
import { useSession } from '../session'
import { useErrorText } from '../use-error-text'
import { access, type CaseRecord } from './contracts'
import { ambiguousWrite, useCasesApi, useScopedWrite } from './scope'

type Operation = 'softDelete' | 'restore' | 'purge'
const props = defineProps<{
    entry: CaseRecord
    trashed: boolean
    scope: string
    reject: (failure: unknown) => void
}>()
const emit = defineEmits<{ completed: [operation: Operation] }>()
const { t } = useI18n()
const api = useCasesApi()
const session = useSession()
const errorText = useErrorText()
const selected = ref<Operation>()
const actions = useTemplateRef('actions')
const write = useScopedWrite(
    computed(() => props.scope),
    props.reject,
)
const permissions = {
    softDelete: access.remove,
    restore: access.restore,
    purge: access.purge,
}
const confirmation = {
    softDelete: 'confirmSoftDelete',
    restore: 'confirmRestore',
    purge: 'confirmPurge',
}
const available = computed(() => {
    const options: Operation[] = props.trashed
        ? ['restore', 'purge']
        : ['softDelete']
    return options.filter((operation) => session.can(permissions[operation]))
})
const error = computed(() => {
    const failure = write.error.value
    if (!failure) return ''
    if (failure instanceof ApiError && failure.status === 404)
        return t('phaseN.lifecycleMissing')
    if (ambiguousWrite(failure)) return t('phaseN.unknownWrite')
    return errorText(failure)
})

function ask(operation: Operation) {
    if (!available.value.includes(operation) || write.pending.value) return
    selected.value = operation
    write.reset()
}

async function cancel() {
    const operation = selected.value
    selected.value = undefined
    write.reset()
    await nextTick()
    const buttons = actions.value?.querySelectorAll('button') ?? []
    Array.from(buttons)
        .find((button) => button.dataset.operation === operation)
        ?.focus()
}

function confirm() {
    const operation = selected.value
    if (!operation || !available.value.includes(operation)) return
    const id = props.entry.id
    const run = {
        softDelete: api.remove,
        restore: api.restore,
        purge: api.purge,
    }[operation]
    void write.run<unknown>(
        () => run(id),
        () => emit('completed', operation),
    )
}
</script>

<template>
    <div v-if="available.length" class="mb-3">
        <div v-if="!selected" ref="actions" class="expedflow-actions">
            <button
                v-for="operation in available"
                :key="operation"
                type="button"
                :data-operation="operation"
                class="btn"
                :class="
                    operation === 'restore'
                        ? 'btn-outline-primary'
                        : 'btn-outline-danger'
                "
                @click="ask(operation)"
            >
                {{ t(`phaseN.${operation}`) }}
            </button>
        </div>
        <ConfirmAction
            v-else
            :prompt="
                t(`phaseN.${confirmation[selected]}`, {
                    code: entry.code,
                    name: entry.name,
                })
            "
            :pending="write.pending.value"
            :label="t(`phaseN.${selected}`)"
            :destructive="selected !== 'restore'"
            @cancel="cancel"
            @confirm="confirm"
        >
            <p v-if="error" class="mb-0 mt-2" role="alert">{{ error }}</p>
        </ConfirmAction>
    </div>
</template>
