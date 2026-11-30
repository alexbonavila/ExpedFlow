<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import TaskChecklist from './TaskChecklist.vue'
import TaskComments from './TaskComments.vue'
import TaskAssignments from './TaskAssignments.vue'
import LifecycleActions from './LifecycleActions.vue'
import { useI18n } from 'vue-i18n'
import RequestFeedback from '../administration/RequestFeedback.vue'
import { useApi } from '../api'
import { useBoardState } from '../boards/use-board-state'
import { parseId } from '../cases/contracts'
import { taskReadGrants, taskRoute, type TaskFields } from './contracts'
import TaskForm from './TaskForm.vue'
import { useTaskScope } from './use-task-scope'

const props = defineProps<{ taskId: string }>()
const { t } = useI18n()
const api = useApi()
const router = useRouter()
const id = computed(() => parseId(props.taskId))
const { scope, can, reject, retry, denied } = useTaskScope(id, taskReadGrants)
const editing = ref(false)
watch(
    scope,
    () => {
        editing.value = false
    },
    { flush: 'sync' },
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
    scope,
    async (signal) => {
        if (!id.value) throw new Error('Missing task ID')
        const task = await api.tasks.detail(id.value, signal)
        const statuses =
            can('statuses.view') && can('tasks.update') && can('tasks.reorder')
                ? await api.cases.statuses(signal)
                : []
        return { task, statuses }
    },
    reject,
)

function remove() {
    const current = data.value?.task
    if (!current || !can('tasks.delete')) return
    void persist(
        () => api.tasks.remove(current.id),
        () => {
            void router.push({
                name: taskRoute.board,
                params: { id: current.expedient_id },
            })
        },
    )
}
function update(fields: TaskFields) {
    const current = data.value?.task
    if (
        !current ||
        !can('tasks.update') ||
        (current.status_id !== fields.status_id && !can('tasks.reorder'))
    )
        return
    const patch = {
        name: fields.name === current.name ? undefined : fields.name,
        description:
            fields.description === current.description
                ? undefined
                : fields.description,
        status_id:
            fields.status_id === current.status_id
                ? undefined
                : fields.status_id,
        scheduled_date:
            fields.scheduled_date === current.scheduled_date
                ? undefined
                : fields.scheduled_date,
        scheduled_time:
            fields.scheduled_time === current.scheduled_time
                ? undefined
                : fields.scheduled_time,
    }
    if (Object.values(patch).every((value) => value === undefined)) return
    void persist(
        () => api.tasks.update(current.id, current.expedient_id, patch),
        () => {
            editing.value = false
        },
    )
}
</script>

<template>
    <RouterLink
        v-if="data"
        :to="{ name: taskRoute.board, params: { id: data.task.expedient_id } }"
        >{{ t('phaseO.taskBoard') }}</RouterLink
    >
    <h1>{{ data?.task.name ?? t('phaseO.taskDetail') }}</h1>
    <RequestFeedback :pending="pending" :error="error" :retry="refresh" />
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
    <template v-if="data">
        <p>{{ data.task.status.name }}</p>
        <p
            v-if="data.task.description"
            class="text-break expedflow-authored-text"
        >
            {{ data.task.description }}
        </p>
        <p v-if="data.task.scheduled_date">
            {{ data.task.scheduled_date }}
            {{ data.task.scheduled_time ?? t('phaseO.allDay') }}
        </p>
        <button
            v-if="can('tasks.update')"
            type="button"
            class="btn btn-outline-primary mb-3"
            :aria-expanded="editing"
            :disabled="!enabled"
            @click="editing = !editing"
        >
            {{ t(editing ? 'cancel' : 'phaseO.editTask') }}
        </button>
        <TaskForm
            v-if="editing && can('tasks.update')"
            :current="data.task"
            :statuses="data.statuses"
            :change-status="can('tasks.reorder') && !!data.statuses.length"
            :pending="!enabled"
            :error="writeError"
            @save="update"
        />
        <LifecycleActions
            v-if="can('tasks.delete') && !editing"
            :actions="['remove']"
            :pending="pending"
            :disabled="!enabled"
            @apply="remove"
        />
        <TaskChecklist :key="data.task.id" :task-id="data.task.id" />
        <TaskComments :key="data.task.id" :task-id="data.task.id" />
        <TaskAssignments :key="data.task.id" :task-id="data.task.id" />
    </template>
</template>
