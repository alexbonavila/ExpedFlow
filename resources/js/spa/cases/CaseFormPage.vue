<script setup lang="ts">
import {
    computed,
    nextTick,
    reactive,
    ref,
    shallowRef,
    useTemplateRef,
    watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '../api'
import { useSession } from '../session'
import { useErrorText } from '../use-error-text'
import {
    access,
    caseRouteNames,
    isId,
    parseId,
    type CaseRecord,
} from './contracts'
import {
    createPayload,
    draftFrom,
    updatePayload,
    validateDraft,
    type CaseDraft,
    type CaseIssues,
} from './case-form'
import FormField from '../FormField.vue'
import TextField from '../TextField.vue'
import SubmitButton from '../SubmitButton.vue'
import { useFieldErrors } from '../use-field-errors'
import CaseStoragePanel from './CaseStoragePanel.vue'
import type { CreatedCase } from './decoders'
import {
    ambiguousWrite,
    useCaseAccess,
    useCasesApi,
    useScopedRead,
    useScopedWrite,
} from './scope'

const props = defineProps<{ id?: string }>()
const { t, locale } = useI18n()
const api = useCasesApi()
const session = useSession()
const errorText = useErrorText()
const editing = computed(() => props.id !== undefined)
const targetId = computed(() => parseId(props.id))
const { scope, denied, reject, retry } = useCaseAccess(() =>
    editing.value
        ? session.can(access.cases) && session.can(access.update)
        : session.can(access.create),
)
const formScope = computed(() => {
    if (!scope.value) return undefined
    if (!editing.value) return `${scope.value}:create`
    return targetId.value ? `${scope.value}:${targetId.value}` : undefined
})
const canTypes = computed(() => session.can(access.types[0]))
const canClients = computed(() => session.can(access.clients[0]))
const canStatuses = computed(() => session.can(access.statuses))
const canChooseAll = computed(
    () => canTypes.value && canClients.value && canStatuses.value,
)
const canCopy = computed(() => access.templateCopy.every(session.can))
const canCopyChecklist = computed(() => access.checklistCopy.every(session.can))

const draft = reactive(draftFrom())
const initial = shallowRef<CaseRecord>()
const created = shallowRef<CreatedCase>()
const localIssues = shallowRef<CaseIssues>({})
const notice = ref('')
const outcomeHeading = useTemplateRef('outcome-heading')
const write = useScopedWrite(formScope, reject)

watch(
    formScope,
    () => {
        Object.assign(draft, draftFrom())
        initial.value = undefined
        created.value = undefined
        localIssues.value = {}
        notice.value = ''
    },
    { flush: 'sync' },
)

const {
    data: entry,
    pending: opening,
    error: entryError,
    reload: reloadEntry,
} = useScopedRead(
    computed(() => (editing.value ? formScope.value : undefined)),
    (signal) => {
        const id = targetId.value
        if (!id) throw new Error('Case ID was not available')
        return api.detail(id, {}, signal)
    },
    reject,
)
watch(entry, (value) => {
    if (value) acceptEntry(value)
})

function acceptEntry(value: CaseRecord) {
    initial.value = value
    Object.assign(draft, draftFrom(value))
}

const {
    data: catalogs,
    error: catalogError,
    pending: catalogPending,
    reload: reloadCatalogs,
} = useScopedRead(
    formScope,
    async (signal) => {
        const [types, clients, statuses] = await Promise.all([
            canTypes.value ? api.types.list({}, signal) : [],
            canClients.value ? api.clients.list({}, signal) : [],
            canStatuses.value ? api.statuses(signal) : [],
        ])
        return { types, clients, statuses }
    },
    reject,
)
watch(locale, () => {
    void reloadCatalogs()
})

const choices = computed(
    () =>
        [
            {
                field: 'expedient_type_id',
                label: 'type',
                allowed: canTypes.value,
                options: catalogs.value?.types,
                current: initial.value?.type,
            },
            {
                field: 'requester_client_id',
                label: 'requester',
                allowed: canClients.value,
                options: catalogs.value?.clients,
                current: initial.value?.requester,
            },
            {
                field: 'represented_client_id',
                label: 'represented',
                allowed: canClients.value,
                options: catalogs.value?.clients,
                current: initial.value?.represented_client,
            },
            {
                field: 'status_id',
                label: 'status',
                allowed: canStatuses.value,
                options: catalogs.value?.statuses,
                current: initial.value?.status,
            },
        ] as const,
)

watch(
    () => draft.expedient_type_id,
    () => {
        draft.copy_template = false
        draft.template_status_id = undefined
    },
    { flush: 'sync' },
)
watch(
    () => draft.copy_template,
    (copy) => {
        if (!copy) draft.template_status_id = undefined
    },
    { flush: 'sync' },
)
const previewScope = computed(() => {
    if (
        !formScope.value ||
        !draft.copy_template ||
        !canCopy.value ||
        !isId(draft.expedient_type_id)
    )
        return undefined
    return `${formScope.value}:${draft.expedient_type_id}`
})
const {
    data: preview,
    pending: previewPending,
    error: previewError,
    reload: reloadPreview,
} = useScopedRead(
    previewScope,
    async (signal) => {
        const id = draft.expedient_type_id
        if (!isId(id)) throw new Error('Case type was not available')
        const templates = await api.templates(id, signal)
        if (signal.aborted) return []
        return Promise.all(
            templates.map(async (template) => ({
                ...template,
                checklist: await api.checklist(id, template.id, signal),
            })),
        )
    },
    reject,
)
const copyBlocked = computed(
    () =>
        !!preview.value?.some((template) => template.checklist.length) &&
        !canCopyChecklist.value,
)
const creationUnconfirmed = computed(
    () => !editing.value && ambiguousWrite(write.error.value),
)
const ready = computed(() =>
    editing.value ? !!initial.value : canChooseAll.value && !!catalogs.value,
)

function submit() {
    if (
        !ready.value ||
        created.value ||
        creationUnconfirmed.value ||
        copyBlocked.value ||
        previewPending.value ||
        (draft.copy_template && !canCopy.value)
    )
        return
    notice.value = ''
    localIssues.value = validateDraft(draft, editing.value)
    if (Object.keys(localIssues.value).length) return
    const before = initial.value
    if (editing.value && before) {
        const body = updatePayload(draft, before)
        if (Object.keys(body).length === 0) {
            notice.value = 'noChanges'
            return
        }
        void write.run(
            () => api.update(before.id, body),
            (result) => {
                acceptEntry(result)
                notice.value = 'caseSaved'
            },
        )
    } else if (!editing.value) {
        const body = createPayload(draft)
        if (!body) return
        void write.run(
            () => api.create(body),
            (result) => {
                created.value = result
                Object.assign(draft, draftFrom())
                void nextTick(() => outcomeHeading.value?.focus())
            },
        )
    }
}

const serverIssue = useFieldErrors(() => write.error.value)
function issue(field: keyof CaseDraft): string | undefined {
    const local = localIssues.value[field]
    return local ? t(`phaseN.${local}`) : serverIssue(field)
}

const codes = [
    'annual_sequence_exhausted',
    'annual_sequence_inconsistent',
    'case_order_exhausted',
]
function writeError(error: unknown) {
    if (ambiguousWrite(error))
        return t(
            editing.value ? 'phaseN.unknownWrite' : 'phaseN.caseCreateUnknown',
        )
    if (error instanceof ApiError && error.code && codes.includes(error.code))
        return t(`phaseN.${error.code}`)
    return errorText(error)
}
</script>

<template>
    <section>
        <RouterLink
            v-if="session.can(access.cases)"
            :to="{
                name: initial ? caseRouteNames.detail : caseRouteNames.cases,
                params: initial ? { id: initial.id } : {},
            }"
        >
            {{ t(initial ? 'phaseN.viewCase' : 'phaseN.returnToCases') }}
        </RouterLink>
        <h1 v-if="!created">
            {{ t(editing ? 'phaseN.editCase' : 'phaseN.createCase') }}
        </h1>
        <div v-if="denied" class="alert alert-warning" role="alert">
            {{ t('forbidden') }}
            <button
                type="button"
                class="btn btn-outline-secondary"
                @click="retry"
            >
                {{ t('retry') }}
            </button>
        </div>
        <template v-else-if="scope">
            <template v-if="created">
                <h1 ref="outcome-heading" tabindex="-1">
                    {{ t('phaseN.caseCreated') }} · {{ created.data.code }}
                </h1>
                <p>{{ created.data.name }}</p>
                <p v-if="created.storage.status === 'failed'" role="status">
                    {{ t('phaseN.caseStorageFailed') }}
                </p>
                <CaseStoragePanel
                    :id="created.data.id"
                    :scope="scope"
                    :initial="created.storage"
                    :reject="reject"
                />
                <RouterLink
                    v-if="session.can(access.cases)"
                    :to="{
                        name: caseRouteNames.detail,
                        params: { id: created.data.id },
                    }"
                    class="btn btn-primary"
                    >{{ t('phaseN.viewCase') }}</RouterLink
                >
            </template>
            <template v-else>
                <p v-if="editing && !targetId">{{ t('notFound') }}</p>
                <div
                    v-else-if="entryError"
                    class="alert alert-danger"
                    role="alert"
                >
                    {{ errorText(entryError) }}
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        @click="reloadEntry"
                    >
                        {{ t('retry') }}
                    </button>
                </div>
                <p v-else-if="opening || catalogPending" role="status">
                    {{ t('phaseN.loading') }}
                </p>
                <div
                    v-if="catalogError"
                    class="alert alert-danger"
                    role="alert"
                >
                    {{ errorText(catalogError) }}
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        @click="reloadCatalogs"
                    >
                        {{ t('retry') }}
                    </button>
                </div>
                <p v-if="!canChooseAll">
                    {{
                        t(
                            editing
                                ? 'phaseN.limitedEdit'
                                : 'phaseN.caseOptionsUnavailable',
                        )
                    }}
                </p>
                <p v-if="initial">
                    <strong>{{ t('phaseN.code') }}</strong>
                    <span>{{ initial.code }}</span>
                </p>
                <p v-if="notice" class="alert alert-success" role="status">
                    {{ t(`phaseN.${notice}`) }}
                </p>
                <div
                    v-if="write.error.value"
                    class="alert alert-danger"
                    role="alert"
                >
                    <p class="mb-1">{{ writeError(write.error.value) }}</p>
                    <button
                        v-if="creationUnconfirmed"
                        type="button"
                        class="btn btn-outline-secondary"
                        @click="write.reset"
                    >
                        {{ t('phaseN.confirmCreateAgain') }}
                    </button>
                </div>
                <form v-if="ready" novalidate @submit.prevent="submit">
                    <fieldset
                        :disabled="write.pending.value || creationUnconfirmed"
                    >
                        <TextField
                            v-model="draft.name"
                            input-id="case-name"
                            :label="t('phaseN.name')"
                            :error="issue('name')"
                            required
                        />
                        <FormField
                            v-slot="{ attributes }"
                            input-id="case-description"
                            :label="t('phaseN.description')"
                            :error="issue('description')"
                        >
                            <textarea
                                v-bind="attributes"
                                v-model="draft.description"
                                rows="4"
                                class="form-control"
                            ></textarea>
                        </FormField>
                        <div class="row">
                            <div
                                v-for="choice in choices"
                                :key="choice.field"
                                class="col-sm-6 mb-3"
                            >
                                <FormField
                                    v-slot="{ attributes }"
                                    :label="t(`phaseN.${choice.label}`)"
                                    :input-id="`case-form-${choice.field}`"
                                    :error="issue(choice.field)"
                                >
                                    <select
                                        v-bind="attributes"
                                        v-model="draft[choice.field]"
                                        class="form-select"
                                        :required="
                                            choice.field !==
                                            'represented_client_id'
                                        "
                                        :disabled="
                                            !choice.allowed ||
                                            !choice.options?.length
                                        "
                                    >
                                        <option
                                            v-if="
                                                choice.field ===
                                                'represented_client_id'
                                            "
                                            :value="null"
                                        >
                                            {{ t('phaseN.none') }}
                                        </option>
                                        <option
                                            v-else
                                            :value="undefined"
                                            disabled
                                        >
                                            {{ t('phaseN.choose') }}
                                        </option>
                                        <option
                                            v-if="
                                                choice.current &&
                                                !choice.options?.some(
                                                    ({ id }) =>
                                                        id ===
                                                        choice.current?.id,
                                                )
                                            "
                                            :value="choice.current.id"
                                        >
                                            {{ choice.current.name }}
                                        </option>
                                        <option
                                            v-for="option in choice.options"
                                            :key="option.id"
                                            :value="option.id"
                                        >
                                            {{ option.name }}
                                        </option>
                                    </select>
                                </FormField>
                            </div>
                        </div>
                        <div v-if="!editing" class="mb-3">
                            <label v-if="canCopy" class="form-check">
                                <input
                                    id="case-copy-template"
                                    v-model="draft.copy_template"
                                    type="checkbox"
                                    class="form-check-input"
                                    :disabled="!draft.expedient_type_id"
                                    :aria-invalid="!!issue('copy_template')"
                                    :aria-describedby="
                                        issue('copy_template')
                                            ? 'case-copy-issues'
                                            : undefined
                                    "
                                />
                                <span class="form-check-label">{{
                                    t('phaseN.copyTemplate')
                                }}</span>
                            </label>
                            <p v-else>{{ t('phaseN.copyUnavailable') }}</p>
                            <p
                                v-if="issue('copy_template')"
                                id="case-copy-issues"
                                class="invalid-feedback d-block"
                            >
                                {{ issue('copy_template') }}
                            </p>
                            <div v-if="draft.copy_template" class="mt-2">
                                <FormField
                                    v-slot="{ attributes }"
                                    input-id="case-template-status"
                                    :label="t('phaseN.templateStatus')"
                                    :error="issue('template_status_id')"
                                >
                                    <select
                                        v-bind="attributes"
                                        v-model="draft.template_status_id"
                                        required
                                        class="form-select"
                                    >
                                        <option :value="undefined" disabled>
                                            {{ t('phaseN.choose') }}
                                        </option>
                                        <option
                                            v-for="option in catalogs?.statuses"
                                            :key="option.id"
                                            :value="option.id"
                                        >
                                            {{ option.name }}
                                        </option>
                                    </select>
                                </FormField>
                                <p v-if="previewPending" role="status">
                                    {{ t('phaseN.loading') }}
                                </p>
                                <div v-else-if="previewError" role="status">
                                    {{ t('phaseN.previewUnavailable') }}
                                    <button
                                        type="button"
                                        class="btn btn-outline-secondary"
                                        @click="reloadPreview"
                                    >
                                        {{ t('retry') }}
                                    </button>
                                </div>
                                <p v-else-if="preview?.length === 0">
                                    {{ t('phaseN.noTemplates') }}
                                </p>
                                <ul v-else-if="preview">
                                    <li
                                        v-for="template in preview"
                                        :key="template.id"
                                    >
                                        {{ template.name }}
                                        <span class="text-body-secondary"
                                            >({{
                                                t('phaseN.checklistCount', {
                                                    count: template.checklist
                                                        .length,
                                                })
                                            }})</span
                                        >
                                    </li>
                                </ul>
                                <p v-if="copyBlocked" class="text-danger">
                                    {{ t('phaseN.checklistPermissions') }}
                                </p>
                            </div>
                        </div>
                        <SubmitButton
                            :label="t('phaseN.save')"
                            :pending-label="t('phaseN.pending')"
                            :pending="write.pending.value"
                            :disabled="copyBlocked || previewPending"
                        />
                    </fieldset>
                </form>
            </template>
        </template>
    </section>
</template>
