<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import RequestFeedback from '../administration/RequestFeedback.vue'
import { useApi } from '../api'
import { useBoardState } from '../boards/use-board-state'
import { parseId } from '../cases/contracts'
import CaseTimestamp from '../cases/CaseTimestamp.vue'
import { taskReadGrants, taskRoute, trashGrants } from './contracts'
import LifecycleActions, { type LifecycleAction } from './LifecycleActions.vue'
import { useTaskScope } from './use-task-scope'

const props = defineProps<{ id: string }>()
const { t } = useI18n()
const api = useApi()
const parent = computed(() => parseId(props.id))
const { scope, can, reject, denied, retry } = useTaskScope(
    parent,
    taskReadGrants,
)
const actions = computed<LifecycleAction[]>(() => [
    ...(can('tasks.restore') ? ['restore' as const] : []),
    ...(can('tasks.force-delete') ? ['purge' as const] : []),
])
const activeScope = computed(() =>
    trashGrants.some(can) ? scope.value : undefined,
)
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
    activeScope,
    (signal) => {
        if (!parent.value) throw new Error('Missing case ID')
        return api.tasks.trash(parent.value, signal)
    },
    reject,
)
function apply(taskId: number, action: LifecycleAction) {
    const caseId = parent.value
    if (
        !caseId ||
        !actions.value.includes(action) ||
        !data.value?.some(({ id }) => id === taskId)
    )
        return
    if (action === 'restore')
        void persist(() => api.tasks.restore(taskId, caseId))
    if (action === 'purge') void persist(() => api.tasks.purge(taskId))
}
</script>
<template>
    <RouterLink
        v-if="parent"
        :to="{ name: taskRoute.board, params: { id: parent } }"
        >{{ t('phaseO.taskBoard') }}</RouterLink
    >
    <h1>{{ t('phaseO.taskTrash') }}</h1>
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
    <ul v-if="data?.length" class="list-unstyled">
        <li v-for="task in data" :key="task.id" class="border rounded p-3 mb-2">
            <details>
                <summary>{{ task.name }}</summary>
                <p>{{ task.status.name }}</p>
                <p class="expedflow-authored-text">{{ task.description }}</p>
                <p><CaseTimestamp :value="task.deleted_at" /></p>
            </details>
            <LifecycleActions
                :actions="actions"
                :pending="pending"
                :disabled="!enabled"
                :prompt="t('phaseO.taskPurgePrompt')"
                @apply="apply(task.id, $event)"
            />
        </li>
    </ul>
</template>
