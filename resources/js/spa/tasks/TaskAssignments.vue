<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import RequestFeedback from '../administration/RequestFeedback.vue'
import { useApi } from '../api'
import { useBoardState } from '../boards/use-board-state'
import { taskReadGrants } from './contracts'
import { useTaskScope } from './use-task-scope'

const props = defineProps<{ taskId: number }>()
const { t } = useI18n()
const api = useApi()
const { scope, can, reject, denied, retry } = useTaskScope(
    computed(() => props.taskId),
    taskReadGrants,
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
        const [members, candidates] = await Promise.all([
            api.tasks.assignees(props.taskId, signal),
            can('tasks.assign')
                ? api.tasks.candidates(props.taskId, signal)
                : [],
        ])
        return { members, candidates }
    },
    reject,
)
const selection = ref<number[]>([])
watch(
    data,
    (result) => {
        selection.value = result?.members.map(({ id }) => id) ?? []
    },
    { flush: 'sync' },
)
const choices = computed(() => {
    const entries = new Map(
        data.value?.candidates.map((candidate) => [
            candidate.id,
            { ...candidate, active: true },
        ]),
    )
    for (const member of data.value?.members ?? [])
        entries.set(member.id, member)
    return [...entries.values()]
})
const changed = computed(() => {
    const ids = data.value?.members.map(({ id }) => id) ?? []
    return (
        ids.length !== selection.value.length ||
        ids.some((id) => !selection.value.includes(id))
    )
})
function assign() {
    if (!changed.value || !can('tasks.assign')) return
    void persist(() => api.tasks.assign(props.taskId, [...selection.value]))
}
</script>
<template>
    <section
        class="border rounded p-3 mt-3"
        :aria-label="t('phaseO.assignees')"
    >
        <h2 class="h5">{{ t('phaseO.assignees') }}</h2>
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
            <ul v-if="data.members.length">
                <li v-for="member in data.members" :key="member.id">
                    {{ member.name }}
                    <span v-if="!member.active"
                        >({{ t('phaseO.disabled') }})</span
                    >
                </li>
            </ul>
            <p v-else>{{ t('noRecords') }}</p>
            <form v-if="can('tasks.assign')" @submit.prevent="assign">
                <fieldset :disabled="!enabled">
                    <legend class="h6">
                        {{ t('phaseO.editAssignments') }}
                    </legend>
                    <label
                        v-for="candidate in choices"
                        :key="candidate.id"
                        class="d-block"
                    >
                        <input
                            v-model="selection"
                            type="checkbox"
                            class="form-check-input"
                            :value="candidate.id"
                        />
                        {{ candidate.name }}
                        <span v-if="!candidate.active"
                            >({{ t('phaseO.disabled') }})</span
                        >
                    </label>
                    <button
                        type="submit"
                        class="btn btn-primary mt-2"
                        :disabled="!changed"
                    >
                        {{ t('save') }}
                    </button>
                </fieldset>
            </form>
        </template>
    </section>
</template>
