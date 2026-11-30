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
    isTagColor,
    isTypeCode,
    type Catalog,
    type CatalogQuery,
    type NamedRecord,
} from './contracts'
import CasePagination from './CasePagination.vue'
import { paginate } from './pagination'
import {
    ambiguousWrite,
    fieldErrors,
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
const { t } = useI18n()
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
const nameInput = useTemplateRef('nameInput')
const cancelDelete = useTemplateRef('cancelDelete')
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
const rows = computed(() => data.value ?? [])
const { page, pages, visibleRows } = paginate(() => rows.value)

watch(
    scope,
    () => {
        page.value = 1
    },
    { flush: 'sync' },
)

function applyQuery() {
    query.value = { ...draftQuery }
    page.value = 1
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
    nameInput.value?.focus()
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

async function confirm(entry: CatalogRow) {
    if (!canManage.value || !scope.value || write.pending.value) return
    resetEditor()
    notice.value = ''
    target.value = entry
    await nextTick()
    cancelDelete.value?.focus()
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

function issues(field: string): readonly string[] {
    const local = localErrors.value[field]
    return local
        ? [t(`phaseN.${local}`)]
        : fieldErrors(write.error.value, field)
}
</script>

<template>
    <section>
        <h1>{{ t(`phaseN.${catalog}`) }}</h1>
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
            <button
                v-if="canManage"
                type="button"
                class="btn btn-primary mb-3"
                @click="edit('new')"
            >
                {{ t('phaseN.add') }}
            </button>
            <p v-if="notice" class="alert alert-success" role="status">
                {{ t(`phaseN.${notice}`) }}
            </p>
            <p v-if="write.error.value" class="alert alert-danger" role="alert">
                {{ errorFor(write.error.value, true) }}
            </p>

            <form
                v-if="editor"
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
                    <div class="mb-3">
                        <label class="form-label" for="catalog-name">{{
                            t('phaseN.name')
                        }}</label>
                        <input
                            id="catalog-name"
                            ref="nameInput"
                            v-model="fields.name"
                            class="form-control"
                            required
                            :aria-invalid="issues('name').length > 0"
                            :aria-describedby="
                                issues('name').length
                                    ? 'catalog-name-errors'
                                    : undefined
                            "
                        />
                        <ul
                            v-if="issues('name').length"
                            id="catalog-name-errors"
                            class="text-danger mb-0"
                        >
                            <li
                                v-for="message in issues('name')"
                                :key="message"
                            >
                                {{ message }}
                            </li>
                        </ul>
                    </div>
                    <div v-if="catalog === 'types'" class="mb-3">
                        <label class="form-label" for="catalog-code">{{
                            t('phaseN.code')
                        }}</label>
                        <input
                            id="catalog-code"
                            v-model="fields.code"
                            class="form-control"
                            inputmode="numeric"
                            maxlength="2"
                            required
                            :readonly="editor !== 'new'"
                            :aria-invalid="issues('code').length > 0"
                            :aria-describedby="
                                issues('code').length
                                    ? 'catalog-code-errors'
                                    : undefined
                            "
                        />
                        <ul
                            v-if="issues('code').length"
                            id="catalog-code-errors"
                            class="text-danger mb-0"
                        >
                            <li
                                v-for="message in issues('code')"
                                :key="message"
                            >
                                {{ message }}
                            </li>
                        </ul>
                    </div>
                    <div v-if="catalog === 'tags'" class="mb-3">
                        <label class="form-label" for="catalog-color"
                            >{{ t('phaseN.color') }} (#RRGGBB)</label
                        >
                        <input
                            id="catalog-color"
                            v-model="fields.color"
                            class="form-control"
                            maxlength="7"
                            required
                            :aria-invalid="issues('color').length > 0"
                            :aria-describedby="
                                issues('color').length
                                    ? 'catalog-color-errors'
                                    : undefined
                            "
                        />
                        <ul
                            v-if="issues('color').length"
                            id="catalog-color-errors"
                            class="text-danger mb-0"
                        >
                            <li
                                v-for="message in issues('color')"
                                :key="message"
                            >
                                {{ message }}
                            </li>
                        </ul>
                    </div>
                    <div class="d-flex gap-2">
                        <button type="submit" class="btn btn-primary">
                            {{
                                t(
                                    write.pending.value
                                        ? 'phaseN.pending'
                                        : 'phaseN.save',
                                )
                            }}
                        </button>
                        <button
                            type="button"
                            class="btn btn-outline-secondary"
                            @click="resetEditor"
                        >
                            {{ t('phaseN.cancel') }}
                        </button>
                    </div>
                </fieldset>
            </form>

            <div
                v-if="target"
                class="alert alert-warning"
                role="group"
                aria-labelledby="catalog-remove"
            >
                <p id="catalog-remove">
                    {{
                        t(
                            catalog === 'tags'
                                ? 'phaseN.confirmRemoveTag'
                                : 'phaseN.confirmRemove',
                            { name: target.name },
                        )
                    }}
                </p>
                <div class="d-flex gap-2">
                    <button
                        ref="cancelDelete"
                        type="button"
                        class="btn btn-outline-secondary"
                        :disabled="write.pending.value"
                        @click="resetEditor"
                    >
                        {{ t('phaseN.cancel') }}
                    </button>
                    <button
                        type="button"
                        class="btn btn-danger"
                        :disabled="write.pending.value"
                        @click="remove"
                    >
                        {{ t('phaseN.remove') }}
                    </button>
                </div>
            </div>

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
                            t('phaseN.sort')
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
                            t('phaseN.direction')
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
                <p v-if="loading" role="status">{{ t('phaseN.loading') }}</p>
                <div
                    v-else-if="readError"
                    class="alert alert-danger"
                    role="alert"
                >
                    {{ errorFor(readError) }}
                    <button
                        type="button"
                        class="btn btn-outline-secondary ms-2"
                        @click="reload"
                    >
                        {{ t('retry') }}
                    </button>
                </div>
                <p v-else-if="rows.length === 0" role="status">
                    {{ t('phaseN.empty') }}
                </p>
                <template v-else>
                    <div
                        class="table-responsive"
                        tabindex="0"
                        role="region"
                        :aria-label="t(`phaseN.${catalog}`)"
                    >
                        <table class="table table-striped align-middle">
                            <thead>
                                <tr>
                                    <th scope="col">{{ t('phaseN.name') }}</th>
                                    <th v-if="catalog === 'types'" scope="col">
                                        {{ t('phaseN.code') }}
                                    </th>
                                    <th v-if="catalog === 'tags'" scope="col">
                                        {{ t('phaseN.color') }}
                                    </th>
                                    <th v-if="canManage" scope="col">
                                        {{ t('phaseN.actions') }}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for="entry in visibleRows"
                                    :key="entry.id"
                                >
                                    <th scope="row">{{ entry.name }}</th>
                                    <td v-if="catalog === 'types'">
                                        {{ entry.code }}
                                    </td>
                                    <td v-if="catalog === 'tags'">
                                        <span
                                            v-if="isTagColor(entry.color)"
                                            aria-hidden="true"
                                            class="d-inline-block rounded border me-1"
                                            :style="{
                                                backgroundColor: entry.color,
                                                width: '1em',
                                                height: '1em',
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
                            </tbody>
                        </table>
                    </div>
                    <CasePagination
                        v-model="page"
                        :pages="pages"
                        :count="rows.length"
                    />
                </template>
            </template>
            <p v-else>{{ t('phaseN.restrictedRead') }}</p>
        </template>
    </section>
</template>
