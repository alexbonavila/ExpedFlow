<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import RequestFeedback from '../administration/RequestFeedback.vue'
import { useApi } from '../api'
import { useBoardState } from '../boards/use-board-state'
import { caseRouteNames, parseId } from '../cases/contracts'
import {
    taskCreateGrants,
    taskRoute,
    type Task,
    type TaskFields,
} from './contracts'
import TaskForm from './TaskForm.vue'
import { useTaskScope } from './use-task-scope'

const props = defineProps<{ id: string }>()
const { t } = useI18n()
const api = useApi()
const parent = computed(() => parseId(props.id))
const { scope, can, reject, denied, retry } = useTaskScope(
    parent,
    taskCreateGrants,
)
const created = shallowRef<Task>()
watch(
    scope,
    () => {
        created.value = undefined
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
    refreshRequired,
} = useBoardState(
    scope,
    async (signal) => {
        if (!parent.value) throw new Error('Missing case ID')
        const [entry, statuses] = await Promise.all([
            api.cases.detail(parent.value, {}, signal),
            can('statuses.view') ? api.cases.statuses(signal) : [],
        ])
        return { entry, statuses }
    },
    reject,
)
function create(fields: TaskFields) {
    const id = parent.value
    if (
        !id ||
        created.value ||
        !data.value?.statuses.some(({ id }) => id === fields.status_id)
    )
        return
    void persist(
        () => api.tasks.create(id, fields),
        (task) => {
            created.value = task
        },
    )
}
</script>

<template>
    <RouterLink
        v-if="parent"
        :to="{ name: caseRouteNames.detail, params: { id: parent } }"
        >{{ t('phaseN.viewCase') }}</RouterLink
    >
    <h1>{{ t('phaseO.createTask') }}</h1>
    <RequestFeedback :pending="pending" :error="error" :retry="refresh" />
    <RequestFeedback :error="writeError" :refresh-required="refreshRequired" />
    <button
        v-if="denied"
        type="button"
        class="btn btn-outline-primary"
        @click="retry"
    >
        {{ t('retry') }}
    </button>
    <p v-if="refreshRequired" role="alert">{{ t('phaseO.verifyCreation') }}</p>
    <template v-if="created">
        <p role="status">{{ t('saved') }}</p>
        <RouterLink
            v-if="can('tasks.view')"
            :to="{ name: taskRoute.detail, params: { taskId: created.id } }"
            >{{ created.name }}</RouterLink
        >
    </template>
    <template v-else-if="data">
        <p>{{ data.entry.code }} {{ data.entry.name }}</p>
        <TaskForm
            v-if="data.statuses.length"
            :statuses="data.statuses"
            :change-status="true"
            :pending="!enabled"
            :error="writeError"
            @save="create"
        />
        <p v-else>{{ t('phaseO.observedStatuses') }}</p>
    </template>
</template>
