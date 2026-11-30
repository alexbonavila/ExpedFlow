<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import RequestFeedback from '../administration/RequestFeedback.vue'
import { useApi } from '../api'
import KanbanBoard from '../boards/KanbanBoard.vue'
import { insertionPosition, type MoveIntent } from '../boards/ordering'
import { useBoardState } from '../boards/use-board-state'
import { caseRouteNames, parseId } from '../cases/contracts'
import { taskReadGrants, taskRoute, trashGrants } from './contracts'
import { useTaskScope } from './use-task-scope'

const props = defineProps<{ id: string }>()
const { t } = useI18n()
const api = useApi()
const heading = useTemplateRef('heading')
const parent = computed(() => parseId(props.id))
const { scope, can, reject, denied, retry } = useTaskScope(
    parent,
    taskReadGrants,
)
const state = useBoardState(
    scope,
    async (signal) => {
        if (!parent.value) throw new Error('Missing case ID')
        const [tasks, statuses] = await Promise.all([
            api.tasks.list(parent.value, signal),
            can('statuses.view')
                ? api.cases.statuses(signal)
                : Promise.resolve(undefined),
        ])
        const columns = new Map(
            (statuses ?? []).map((column) => [column.id, column]),
        )
        for (const task of tasks)
            if (!columns.has(task.status_id))
                columns.set(task.status_id, task.status)
        return [...columns.values()]
            .sort(
                (left, right) =>
                    left.position - right.position || left.id - right.id,
            )
            .map((column) => ({
                ...column,
                cards: tasks.filter((task) => task.status_id === column.id),
            }))
    },
    reject,
    true,
)
const {
    data,
    pending,
    error,
    busy,
    enabled,
    persist,
    refresh,
    writeError,
    saved,
    refreshRequired,
} = state
const tasks = computed(
    () =>
        new Map(
            data.value?.flatMap(({ cards }) =>
                cards.map((task) => [task.id, task]),
            ),
        ),
)
const canMove = () => !!scope.value && can('tasks.reorder')
async function move(intent: MoveIntent) {
    const id = parent.value
    if (!id || !data.value || !canMove()) return
    const position = insertionPosition(data.value, intent)
    if (position !== undefined)
        if (
            await persist(() =>
                api.tasks.move(intent.id, id, intent.to, position),
            )
        ) {
            await nextTick()
            heading.value?.focus()
        }
}
</script>

<template>
    <RouterLink
        v-if="parent"
        :to="{ name: caseRouteNames.detail, params: { id: parent } }"
        >{{ t('phaseN.viewCase') }}</RouterLink
    >
    <div class="expedflow-page-heading mb-3">
        <h1 ref="heading" tabindex="-1">{{ t('phaseO.taskBoard') }}</h1>
        <div class="expedflow-actions">
            <RouterLink
                v-if="data && trashGrants.some(can)"
                :to="{ name: taskRoute.trash, params: { id: parent } }"
                class="btn btn-outline-secondary"
                >{{ t('phaseO.taskTrash') }}</RouterLink
            >
            <RouterLink
                v-if="data && can('tasks.create')"
                class="btn btn-primary"
                :to="{ name: taskRoute.create, params: { id: parent } }"
                >{{ t('phaseO.createTask') }}</RouterLink
            >
            <button
                type="button"
                class="btn btn-outline-primary"
                :disabled="busy"
                @click="denied ? retry() : refresh()"
            >
                {{ t('refreshRecords') }}
            </button>
        </div>
    </div>
    <p v-if="denied" role="alert">{{ t('forbidden') }}</p>
    <RequestFeedback :pending="pending" :error="error" :retry="refresh" />
    <RequestFeedback
        :error="writeError"
        :success="saved"
        :refresh-required="refreshRequired"
    />
    <template v-if="data">
        <p v-if="!can('statuses.view')">{{ t('phaseO.observedStatuses') }}</p>
        <p v-if="!data.length">{{ t('noRecords') }}</p>
        <KanbanBoard
            :columns="data"
            :enabled="enabled && canMove()"
            :can-move="canMove"
            @move="move"
        >
            <template #card="{ card }">
                <RouterLink
                    :to="{
                        name: taskRoute.detail,
                        params: { taskId: card.id },
                    }"
                    >{{ card.name }}</RouterLink
                >
                <p v-if="tasks.get(card.id)?.scheduled_date" class="small mb-1">
                    {{ tasks.get(card.id)?.scheduled_date }}
                    {{
                        tasks.get(card.id)?.scheduled_time ?? t('phaseO.allDay')
                    }}
                </p>
                <ul
                    v-if="tasks.get(card.id)?.assignees.length"
                    class="list-unstyled small mb-1"
                >
                    <li
                        v-for="person in tasks.get(card.id)?.assignees"
                        :key="person.id"
                    >
                        {{ person.name }}
                    </li>
                </ul>
            </template>
        </KanbanBoard>
    </template>
</template>
