<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import FormField from '../FormField.vue'
import RequestFeedback from '../administration/RequestFeedback.vue'
import { useApi } from '../api'
import { useBoardState } from '../boards/use-board-state'
import CaseTimestamp from '../cases/CaseTimestamp.vue'
import { useFieldErrors } from '../use-field-errors'
import { taskReadGrants } from './contracts'
import LifecycleActions, { type LifecycleAction } from './LifecycleActions.vue'
import { useTaskScope } from './use-task-scope'

const props = defineProps<{ taskId: number }>()
const { t } = useI18n()
const api = useApi()
const { scope, can, reject, retry, denied } = useTaskScope(
    computed(() => props.taskId),
    taskReadGrants,
)
const trash = ref(false)
const canTrash = computed(
    () => can('task-comments.restore') || can('task-comments.force-delete'),
)
const listing = computed(() =>
    scope.value && (!trash.value || canTrash.value)
        ? JSON.stringify([scope.value, trash.value])
        : undefined,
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
    listing,
    (signal) => api.tasks.comments(props.taskId, trash.value, signal),
    reject,
)
const fieldError = useFieldErrors(() => writeError.value)
const body = ref('')
const edited = ref<number>()
const input = useTemplateRef('body')
function cancel() {
    edited.value = undefined
    body.value = ''
}
watch(listing, cancel, { flush: 'sync' })
const actions = computed<LifecycleAction[]>(() =>
    trash.value
        ? [
              ...(can('task-comments.restore') ? ['restore' as const] : []),
              ...(can('task-comments.force-delete') ? ['purge' as const] : []),
          ]
        : can('task-comments.delete')
          ? ['remove']
          : [],
)
function edit(id: number, text: string) {
    edited.value = id
    body.value = text
    void nextTick(() => input.value?.focus())
}
function save() {
    const id = edited.value
    if (trash.value || !body.value.trim()) return
    if (id === undefined && can('task-comments.create')) {
        void persist(
            () => api.tasks.addComment(props.taskId, body.value),
            cancel,
        )
    } else if (
        id !== undefined &&
        can('task-comments.update') &&
        data.value?.some((comment) => comment.id === id)
    ) {
        void persist(
            () => api.tasks.editComment(props.taskId, id, body.value),
            cancel,
        )
    }
}
function apply(id: number, action: LifecycleAction) {
    if (
        !actions.value.includes(action) ||
        !data.value?.some((comment) => comment.id === id)
    )
        return
    if (action === 'restore')
        void persist(() => api.tasks.restoreComment(props.taskId, id), cancel)
    if (action === 'remove')
        void persist(() => api.tasks.removeComment(props.taskId, id), cancel)
    if (action === 'purge')
        void persist(() => api.tasks.purgeComment(props.taskId, id), cancel)
}
</script>
<template>
    <section class="border rounded p-3 mt-3" :aria-label="t('phaseO.comments')">
        <h2 class="h5">{{ t('phaseO.comments') }}</h2>
        <button
            v-if="canTrash"
            type="button"
            class="btn btn-outline-secondary mb-2"
            :aria-pressed="trash"
            @click="trash = !trash"
        >
            {{ t(trash ? 'phaseO.activeComments' : 'phaseO.commentTrash') }}
        </button>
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
            <li
                v-for="comment in data"
                :key="comment.id"
                class="border rounded p-2 mb-2"
            >
                <div>
                    <strong>{{
                        comment.author.name ?? t('phaseN.none')
                    }}</strong>
                    · <CaseTimestamp :value="comment.created_at" />
                </div>
                <p class="expedflow-authored-text text-break">
                    {{ comment.body }}
                </p>
                <div class="expedflow-actions">
                    <button
                        v-if="!trash && can('task-comments.update')"
                        type="button"
                        class="btn btn-outline-primary"
                        :disabled="!enabled"
                        @click="edit(comment.id, comment.body)"
                    >
                        {{ t('phaseO.editComment') }}
                    </button>
                    <LifecycleActions
                        v-if="actions.length"
                        :actions="actions"
                        :pending="pending"
                        :disabled="!enabled"
                        @apply="apply(comment.id, $event)"
                    />
                </div>
            </li>
        </ul>
        <form
            v-if="
                data &&
                !trash &&
                (edited === undefined
                    ? can('task-comments.create')
                    : can('task-comments.update'))
            "
            @submit.prevent="save"
        >
            <FormField
                v-slot="{ attributes }"
                :label="
                    t(
                        edited === undefined
                            ? 'phaseO.addComment'
                            : 'phaseO.editComment',
                    )
                "
                :error="fieldError('body')"
            >
                <textarea
                    ref="body"
                    v-bind="attributes"
                    v-model="body"
                    class="form-control"
                    required
                    maxlength="65535"
                    :disabled="!enabled"
                />
            </FormField>
            <div class="expedflow-actions">
                <button
                    type="submit"
                    class="btn btn-primary"
                    :disabled="!enabled || !body.trim()"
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
