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
import ConfirmAction from '../administration/ConfirmAction.vue'
import RequestFeedback from '../administration/RequestFeedback.vue'
import FormActions from '../FormActions.vue'
import TextField from '../TextField.vue'
import { useFieldErrors } from '../use-field-errors'
import { useSession } from '../session'
import { useErrorText } from '../use-error-text'
import {
    access,
    isTagColor,
    isTypeCode,
    type Catalog,
    type CatalogQuery,
    type NamedRecord,
} from './contracts'
import PageControls from '../administration/PageControls.vue'
import RecordTable from '../RecordTable.vue'
import SortHeader from '../tables/SortHeader.vue'
import TableControls from '../tables/TableControls.vue'
import TableCsvButton from '../tables/TableCsvButton.vue'
import { useRecordTable, type RecordColumn } from '../tables/use-record-table'
import {
    ambiguousWrite,
    useCaseAccess,
    useCasesApi,
    useScopedRead,
    useScopedWrite,
} from './scope'

interface CatalogRow extends NamedRecord {
    code?: string
    color?: string
}

const props = defineProps<{ catalog: Catalog }>()
const { t, locale } = useI18n()
const errorText = useErrorText()
const api = useCasesApi()
const session = useSession()
const canView = computed(() => session.can(access[props.catalog][0]))
const canManage = computed(() => session.can(access[props.catalog][1]))
const { scope, denied, reject, retry } = useCaseAccess(
    () => canView.value || canManage.value,
)
const readScope = computed(() =>
    canView.value && scope.value
        ? `${props.catalog}:${scope.value}`
        : undefined,
)
const draftQuery = reactive<CatalogQuery<'name' | 'id' | 'code'>>({})
const query = shallowRef({ ...draftQuery })
const write = useScopedWrite(
    computed(() => (canManage.value ? scope.value : undefined)),
    reject,
)
const editor = ref<false | 'new' | CatalogRow>(false)
const target = shallowRef<CatalogRow>()
const fields = reactive({ name: '', code: '', color: '' })
const localErrors = ref<Record<string, string>>({})
const notice = ref('')
const editorForm = useTemplateRef('editor-form')
const conflictCodes = [
    'client_name_conflict',
    'client_referenced',
    'type_code_conflict',
    'type_referenced',
    'tag_name_conflict',
]

function resetEditor() {
    editor.value = false
    target.value = undefined
    Object.assign(fields, { name: '', code: '', color: '' })
    localErrors.value = {}
    write.reset()
}

watch(
    [scope, () => props.catalog],
    () => {
        resetEditor()
        notice.value = ''
        Object.assign(draftQuery, {
            q: '',
            sort: undefined,
            direction: undefined,
        })
        query.value = {}
    },
    { flush: 'sync' },
)

const {
    data,
    error: readError,
    pending: loading,
    reload,
} = useScopedRead<CatalogRow[]>(
    readScope,
    (signal) => api[props.catalog].list(query.value, signal),
    reject,
)
const columns = computed<readonly RecordColumn<CatalogRow>[]>(() => [
    { id: 'name', value: (row) => row.name },
    ...(props.catalog === 'types'
        ? [{ id: 'code', value: (row: CatalogRow) => row.code }]
        : []),
    ...(props.catalog === 'tags'
        ? [{ id: 'color', value: (row: CatalogRow) => row.color }]
        : []),
])
const exportFiles = {
    clients: 'expedflow-clients.csv',
    types: 'expedflow-case-types.csv',
    tags: 'expedflow-tags.csv',
} as const
const csvColumns = computed(() =>
    columns.value.map((column) => ({
        label: t(`phaseN.${column.id}`),
        value: column.value,
    })),
)
const {
    page,
    pages,
    pageSize,
    search,
    sorting,
    sort,
    clearSort,
    filtered,
    visible: visibleRows,
} = useRecordTable({
    rows: data,
    scope: readScope,
    columns,
    locale,
    pageSize: 10,
})
const canExport = () =>
    !!readScope.value &&
    !!data.value &&
    !loading.value &&
    !readError.value &&
    !write.pending.value &&
    !write.refreshRequired.value

function applyQuery() {
    query.value = { ...draftQuery }
    clearSort()
    void reload()
}

async function edit(entry: 'new' | CatalogRow) {
    if (!canManage.value || !scope.value || write.pending.value) return
    resetEditor()
    notice.value = ''
    editor.value = entry
    if (entry !== 'new')
        Object.assign(fields, {
            name: entry.name,
            code: entry.code ?? '',
            color: entry.color ?? '',
        })
    await nextTick()
    editorForm.value?.querySelector('input')?.focus()
}

function finish(message: string) {
    resetEditor()
    notice.value = message
    void reload()
}

function submit() {
    const editing = editor.value
    if (!editing) return
    const name = fields.name.trim()
    const errors: Record<string, string> = {}
    if (name.length === 0 || [...name].length > 255) errors.name = 'nameInvalid'
    if (
        props.catalog === 'types' &&
        editing === 'new' &&
        !isTypeCode(fields.code)
    )
        errors.code = 'codeInvalid'
    if (props.catalog === 'tags' && !isTagColor(fields.color))
        errors.color = 'colorInvalid'
    localErrors.value = errors
    if (Object.keys(errors).length > 0) return
    const { code, color } = fields
    const save = (): Promise<CatalogRow> => {
        switch (props.catalog) {
            case 'clients':
                return editing === 'new'
                    ? api.clients.create(name)
                    : api.clients.update(editing.id, name)
            case 'types':
                return editing === 'new'
                    ? api.types.create(name, code)
                    : api.types.update(editing.id, name)
            case 'tags':
                return editing === 'new'
                    ? api.tags.create(name, color)
                    : api.tags.update(editing.id, { name, color })
        }
    }
    void write.run(save, () => finish('saved'))
}

function confirm(entry: CatalogRow) {
    if (!canManage.value || !scope.value || write.pending.value) return
    resetEditor()
    notice.value = ''
    target.value = entry
}

function remove() {
    const entry = target.value
    if (entry)
        void write.run(
            () => api[props.catalog].remove(entry.id),
            () => finish('deleted'),
        )
}

function errorFor(error: unknown, mutation = false): string {
    if (mutation && ambiguousWrite(error)) return t('phaseN.unknownWrite')
    if (
        error instanceof ApiError &&
        error.code &&
        conflictCodes.includes(error.code)
    )
        return t(`phaseN.${error.code}`)
    return errorText(error)
}

const serverIssue = useFieldErrors(() => write.error.value)
function issue(field: string): string | undefined {
    const local = localErrors.value[field]
    return local ? t(`phaseN.${local}`) : serverIssue(field)
}
</script>

<template>
    <section>
        <div class="expedflow-page-heading">
            <h1>{{ t(`phaseN.${catalog}`) }}</h1>
            <button
                v-if="scope && canManage"
                type="button"
                class="btn btn-primary"
                @click="edit('new')"
            >
                {{ t('phaseN.add') }}
            </button>
        </div>
        <div v-if="denied" class="alert alert-warning" role="alert">
            {{ t('forbidden') }}
            <button
                type="button"
                class="btn btn-outline-secondary ms-2"
                @click="retry"
            >
                {{ t('retry') }}
            </button>
        </div>
        <template v-else-if="scope">
            <p v-if="notice" class="alert alert-success" role="status">
                {{ t(`phaseN.${notice}`) }}
            </p>
            <p v-if="write.error.value" class="alert alert-danger" role="alert">
                {{ errorFor(write.error.value, true) }}
            </p>

            <form
                v-if="editor"
                ref="editor-form"
                class="card card-body mb-3"
                novalidate
                @submit.prevent="submit"
            >
                <fieldset :disabled="write.pending.value">
                    <legend>
                        {{
                            editor === 'new'
                                ? t('phaseN.add')
                                : t('phaseN.editRecord', { name: editor.name })
                        }}
                    </legend>
                    <TextField
                        v-model="fields.name"
                        input-id="catalog-name"
                        :label="t('phaseN.name')"
                        :error="issue('name')"
                        required
                    />
                    <TextField
                        v-if="catalog === 'types'"
                        v-model="fields.code"
                        input-id="catalog-code"
                        :label="t('phaseN.code')"
                        :error="issue('code')"
                        inputmode="numeric"
                        maxlength="2"
                        required
                        :readonly="editor !== 'new'"
                    />
                    <TextField
                        v-if="catalog === 'tags'"
                        v-model="fields.color"
                        input-id="catalog-color"
                        :label="`${t('phaseN.color')} (#RRGGBB)`"
                        :error="issue('color')"
                        maxlength="7"
                        required
                    />
                    <FormActions
                        :pending="write.pending.value"
                        :label="t('phaseN.save')"
                        @cancel="resetEditor"
                    />
                </fieldset>
            </form>

            <ConfirmAction
                v-if="target"
                :prompt="
                    t(
                        catalog === 'tags'
                            ? 'phaseN.confirmRemoveTag'
                            : 'phaseN.confirmRemove',
                        { name: target.name },
                    )
                "
                :pending="write.pending.value"
                :label="t('phaseN.remove')"
                destructive
                @cancel="resetEditor"
                @confirm="remove"
            />

            <template v-if="canView">
                <form
                    class="row g-2 align-items-end mb-3"
                    @submit.prevent="applyQuery"
                >
                    <div class="col-sm">
                        <label class="form-label" for="catalog-search">{{
                            t('phaseN.search')
                        }}</label>
                        <input
                            id="catalog-search"
                            v-model="draftQuery.q"
                            type="search"
                            maxlength="255"
                            class="form-control"
                        />
                    </div>
                    <div class="col-sm-auto">
                        <label class="form-label" for="catalog-sort">{{
                            t('phasePTableServerSort')
                        }}</label>
                        <select
                            id="catalog-sort"
                            v-model="draftQuery.sort"
                            class="form-select"
                        >
                            <option :value="undefined">
                                {{
                                    t(
                                        catalog === 'types'
                                            ? 'phaseN.code'
                                            : 'phaseN.name',
                                    )
                                }}
                            </option>
                            <option v-if="catalog === 'types'" value="name">
                                {{ t('phaseN.name') }}
                            </option>
                            <option value="id">{{ t('phaseN.id') }}</option>
                        </select>
                    </div>
                    <div class="col-sm-auto">
                        <label class="form-label" for="catalog-direction">{{
                            t('phasePTableServerDirection')
                        }}</label>
                        <select
                            id="catalog-direction"
                            v-model="draftQuery.direction"
                            class="form-select"
                        >
                            <option :value="undefined">
                                {{ t('phaseN.asc') }}
                            </option>
                            <option value="desc">{{ t('phaseN.desc') }}</option>
                        </select>
                    </div>
                    <div class="col-auto">
                        <button type="submit" class="btn btn-outline-primary">
                            {{ t('phaseN.filter') }}
                        </button>
                    </div>
                </form>
                <TableControls
                    v-model:search="search"
                    v-model:page-size="pageSize"
                    :default-size="10"
                />
                <TableCsvButton
                    :rows="filtered"
                    :columns="csvColumns"
                    :filename="exportFiles[catalog]"
                    :ready="canExport"
                />
                <RequestFeedback
                    :pending="loading"
                    :error="readError"
                    :empty="filtered.length === 0"
                    :retry="reload"
                />
                <template v-if="data && !loading && !readError">
                    <RecordTable :caption="t(`phaseN.${catalog}`)">
                        <template #head>
                            <SortHeader
                                v-for="column in columns"
                                :key="column.id"
                                :label="t(`phaseN.${column.id}`)"
                                :descending="
                                    sorting?.id === column.id
                                        ? sorting.desc
                                        : undefined
                                "
                                @sort="sort(column.id)"
                            />
                            <th v-if="canManage" scope="col">
                                {{ t('phaseN.actions') }}
                            </th>
                        </template>
                        <tr v-for="entry in visibleRows" :key="entry.id">
                            <th scope="row">{{ entry.name }}</th>
                            <td v-if="catalog === 'types'">
                                {{ entry.code }}
                            </td>
                            <td v-if="catalog === 'tags'">
                                <span
                                    v-if="isTagColor(entry.color)"
                                    aria-hidden="true"
                                    class="expedflow-tag-swatch rounded border me-1"
                                    :style="{
                                        backgroundColor: entry.color,
                                    }"
                                ></span>
                                {{ entry.color }}
                            </td>
                            <td v-if="canManage">
                                <button
                                    type="button"
                                    class="btn btn-sm btn-outline-primary me-2"
                                    :disabled="write.pending.value"
                                    :aria-label="
                                        t('phaseN.editRecord', {
                                            name: entry.name,
                                        })
                                    "
                                    @click="edit(entry)"
                                >
                                    {{ t('phaseN.edit') }}
                                </button>
                                <button
                                    type="button"
                                    class="btn btn-sm btn-outline-danger"
                                    :disabled="write.pending.value"
                                    :aria-label="
                                        t('phaseN.removeRecord', {
                                            name: entry.name,
                                        })
                                    "
                                    @click="confirm(entry)"
                                >
                                    {{ t('phaseN.remove') }}
                                </button>
                            </td>
                        </tr>
                    </RecordTable>
                    <PageControls v-model="page" :pages="pages" />
                </template>
            </template>
            <p v-else>{{ t('phaseN.restrictedRead') }}</p>
        </template>
    </section>
</template>
