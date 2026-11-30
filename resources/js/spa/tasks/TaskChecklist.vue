<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import TextField from '../TextField.vue'
import { moveRecord } from '../administration/ordering'
import RequestFeedback from '../administration/RequestFeedback.vue'
import { useApi } from '../api'
import { useBoardState } from '../boards/use-board-state'
import { useFieldErrors } from '../use-field-errors'
import { taskReadGrants } from './contracts'
import LifecycleActions from './LifecycleActions.vue'
import { useTaskScope } from './use-task-scope'

const props = defineProps<{ taskId: number }>()
const { t } = useI18n()
const api = useApi()
const { scope, can, reject, retry, denied } = useTaskScope(
    computed(() => props.taskId),
    taskReadGrants,
)
const manage = computed(() => can('task-checklists.manage'))
const {
    data,
    pending,
    error,
    enabled,
    persist,
    refresh,
    writeError,
    saved,
    refreshRequired,
} = useBoardState(
    scope,
    (signal) => api.tasks.checklist(props.taskId, signal),
    reject,
)
const fieldError = useFieldErrors(() => writeError.value)
const name = ref('')
const edited = ref<number>()
function cancel() {
    name.value = ''
    edited.value = undefined
}
watch(scope, cancel, { flush: 'sync' })
function save() {
    const text = name.value.trim()
    const id = edited.value
    if (!manage.value || !text) return
    if (id === undefined)
        void persist(() => api.tasks.addItem(props.taskId, text), cancel)
    else if (data.value?.some((item) => item.id === id))
        update(id, { name: text }, cancel)
}
function update(
    id: number,
    changes: { name?: string; completed?: boolean },
    done?: () => void,
) {
    if (!manage.value || !data.value?.some((item) => item.id === id)) return
    void persist(() => api.tasks.updateItem(props.taskId, id, changes), done)
}
function remove(id: number) {
    if (manage.value && data.value?.some((item) => item.id === id))
        void persist(() => api.tasks.removeItem(props.taskId, id), cancel)
}
function reorder(id: number, step: -1 | 1) {
    if (!manage.value || !data.value) return
    const ordered = moveRecord(data.value, id, step)
    if (ordered)
        void persist(() =>
            api.tasks.orderItems(
                props.taskId,
                ordered.map(({ id }) => id),
            ),
        )
}
</script>
<template>
    <section
        class="border rounded p-3 mt-3"
        :aria-label="t('phaseO.checklist')"
    >
        <h2 class="h5">{{ t('phaseO.checklist') }}</h2>
        <RequestFeedback
            :pending="pending"
            :error="error"
            :retry="refresh"
            :empty="data?.length === 0"
        />
        <RequestFeedback
            :error="writeError"
            :success="saved"
            :refresh-required="refreshRequired"
            :retry="refreshRequired ? refresh : undefined"
        />
        <button
            v-if="denied"
            type="button"
            class="btn btn-outline-primary"
            @click="retry"
        >
            {{ t('retry') }}
        </button>
        <ol v-if="data?.length">
            <li v-for="(item, index) in data" :key="item.id" class="mb-3">
                <label class="d-block text-break">
                    <input
                        type="checkbox"
                        class="form-check-input"
                        :checked="item.completed"
                        :disabled="!manage || !enabled"
                        @click.prevent="
                            update(item.id, { completed: !item.completed })
                        "
                    />
                    {{ item.name }}
                </label>
                <div v-if="manage" class="expedflow-actions mt-2">
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        :disabled="!enabled || index === 0"
                        @click="reorder(item.id, -1)"
                    >
                        {{ t('moveUp', { name: item.name }) }}
                    </button>
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        :disabled="
                            !enabled || index === (data?.length ?? 0) - 1
                        "
                        @click="reorder(item.id, 1)"
                    >
                        {{ t('moveDown', { name: item.name }) }}
                    </button>
                    <button
                        type="button"
                        class="btn btn-outline-primary"
                        :disabled="!enabled"
                        @click="
                            edited = item.id
                            name = item.name
                        "
                    >
                        {{ t('phaseO.editItem') }}
                    </button>
                    <LifecycleActions
                        :actions="['purge']"
                        :pending="pending"
                        :disabled="!enabled"
                        @apply="remove(item.id)"
                    />
                </div>
            </li>
        </ol>
        <form v-if="data && manage" @submit.prevent="save">
            <TextField
                v-model="name"
                :label="
                    t(
                        edited === undefined
                            ? 'createChecklistItem'
                            : 'phaseO.editItem',
                    )
                "
                required
                maxlength="255"
                :error="fieldError('name')"
                :disabled="!enabled"
            />
            <div class="expedflow-actions">
                <button
                    type="submit"
                    class="btn btn-primary"
                    :disabled="!enabled || !name.trim()"
                >
                    {{ t('save') }}
                </button>
                <button
                    v-if="edited !== undefined"
                    type="button"
                    class="btn btn-outline-secondary"
                    @click="cancel"
                >
                    {{ t('cancel') }}
                </button>
            </div>
        </form>
    </section>
</template>
