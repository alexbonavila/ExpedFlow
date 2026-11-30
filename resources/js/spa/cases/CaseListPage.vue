<script setup lang="ts">
import { computed, reactive, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSession } from '../session'
import { useErrorText } from '../use-error-text'
import CasePagination from './CasePagination.vue'
import CaseTags from './CaseTags.vue'
import CaseTimestamp from './CaseTimestamp.vue'
import { buildCaseCsv, downloadCaseCsv } from './csv'
import {
    access,
    canReadTrash,
    caseRouteNames,
    type CaseQuery,
    type CaseRecord,
    type TrashedCase,
} from './contracts'
import { paginate } from './pagination'
import { useCaseAccess, useCasesApi, useScopedRead } from './scope'
import { useCasesWorkspace } from './workspace'

const props = defineProps<{ trashed?: boolean }>()
const { t, locale } = useI18n()
const errorText = useErrorText()
const api = useCasesApi()
const session = useSession()
const workspace = useCasesWorkspace()
const kind = computed(() => (props.trashed ? 'trash' : 'active'))
const { scope, denied, reject, retry } = useCaseAccess(() =>
    props.trashed ? canReadTrash(session.can) : session.can(access.cases),
)
const listScope = computed(() =>
    scope.value ? `${scope.value}:${kind.value}` : undefined,
)
const notice = shallowRef('')
const canViewTags = computed(() => session.can(access.tags[0]))
const draft = reactive<CaseQuery>({})
const selectedTags = shallowRef<number[]>([])
const filters = shallowRef<CaseQuery>({})
const filterIssue = shallowRef(false)

function resetDraft(query: CaseQuery) {
    Object.assign(draft, {
        q: '',
        sort: undefined,
        direction: undefined,
        status_id: undefined,
        expedient_type_id: undefined,
        requester_client_id: undefined,
        represented_client_id: undefined,
        ...query,
    })
    selectedTags.value = [...(query.tag_ids ?? [])]
    filterIssue.value = false
}

watch(
    listScope,
    (current) => {
        const saved = current ? workspace.readFilters(kind.value) : {}
        resetDraft(saved)
        filters.value = saved
        notice.value = current ? (workspace.takeNotice(kind.value) ?? '') : ''
    },
    { immediate: true, flush: 'sync' },
)

const { data, pending, error, reload } = useScopedRead<
    (CaseRecord | TrashedCase)[]
>(
    listScope,
    (signal) => {
        const query: CaseQuery = {
            ...filters.value,
            include: canViewTags.value ? 'tags' : undefined,
        }
        return props.trashed
            ? api.trash(query, signal)
            : api.activeCases(query, signal)
    },
    reject,
)
const {
    data: catalogs,
    error: catalogError,
    reload: reloadCatalogs,
} = useScopedRead(
    scope,
    async (signal) => {
        const [statuses, types, clients, tags] = await Promise.all([
            session.can(access.statuses) ? api.statuses(signal) : [],
            session.can(access.types[0]) ? api.types.list({}, signal) : [],
            session.can(access.clients[0]) ? api.clients.list({}, signal) : [],
            canViewTags.value ? api.tags.list({}, signal) : [],
        ])
        return { statuses, types, clients, tags }
    },
    reject,
)

watch(locale, () => {
    void reload()
    void reloadCatalogs()
})

const selectors = computed(
    () =>
        [
            {
                key: 'status_id',
                label: 'status',
                options: catalogs.value?.statuses,
                allowed: session.can(access.statuses),
            },
            {
                key: 'expedient_type_id',
                label: 'type',
                options: catalogs.value?.types,
                allowed: session.can(access.types[0]),
            },
            {
                key: 'requester_client_id',
                label: 'requester',
                options: catalogs.value?.clients,
                allowed: session.can(access.clients[0]),
            },
            {
                key: 'represented_client_id',
                label: 'represented',
                options: catalogs.value?.clients,
                allowed: session.can(access.clients[0]),
            },
        ] as const,
)
const rows = computed(() => data.value ?? [])
const { page, pages, visibleRows } = paginate(() => rows.value)
watch(
    listScope,
    () => {
        page.value = 1
    },
    { flush: 'sync' },
)

function apply() {
    filterIssue.value = selectedTags.value.length > 100
    if (filterIssue.value) return
    const query: CaseQuery = {
        ...draft,
        tag_ids:
            canViewTags.value && selectedTags.value.length
                ? [...selectedTags.value]
                : undefined,
    }
    workspace.saveFilters(kind.value, query)
    filters.value = query
    page.value = 1
    void reload()
}

function clearFilters() {
    resetDraft({})
    apply()
}
function exportCases() {
    if (
        !props.trashed &&
        listScope.value &&
        rows.value.length &&
        !pending.value
    ) {
        downloadCaseCsv(
            buildCaseCsv(rows.value, (column) => t(`phaseN.${column}`)),
        )
    }
}
</script>

<template>
    <section>
        <h1>{{ t(trashed ? 'phaseN.trash' : 'phaseN.cases') }}</h1>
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
            <p v-if="notice" class="alert alert-success" role="status">
                {{ t(`phaseN.${notice}`) }}
            </p>
            <RouterLink
                v-if="
                    trashed
                        ? session.can(access.cases)
                        : canReadTrash(session.can)
                "
                :to="{
                    name: trashed ? caseRouteNames.cases : caseRouteNames.trash,
                }"
                class="btn btn-outline-secondary me-2 mb-3"
            >
                {{ t(trashed ? 'phaseN.returnToCases' : 'phaseN.trash') }}
            </RouterLink>
            <RouterLink
                v-if="!trashed && session.can(access.create)"
                :to="{ name: caseRouteNames.create }"
                class="btn btn-primary mb-3"
            >
                {{ t('phaseN.createCase') }}
            </RouterLink>
            <form class="row g-2 mb-3" @submit.prevent="apply">
                <div class="col-12 col-md-6">
                    <label class="form-label" for="case-search">{{
                        t('phaseN.search')
                    }}</label>
                    <input
                        id="case-search"
                        v-model="draft.q"
                        type="search"
                        maxlength="255"
                        class="form-control"
                    />
                </div>
                <div class="col-6 col-md-3">
                    <label class="form-label" for="case-sort">{{
                        t('phaseN.sort')
                    }}</label>
                    <select
                        id="case-sort"
                        v-model="draft.sort"
                        class="form-select"
                    >
                        <option :value="undefined">
                            {{ t('phaseN.code') }}
                        </option>
                        <option value="name">{{ t('phaseN.name') }}</option>
                        <option value="created_at">
                            {{ t('phaseN.created') }}
                        </option>
                        <option value="column_position">
                            {{ t('phaseN.columnPosition') }}
                        </option>
                    </select>
                </div>
                <div class="col-6 col-md-3">
                    <label class="form-label" for="case-direction">{{
                        t('phaseN.direction')
                    }}</label>
                    <select
                        id="case-direction"
                        v-model="draft.direction"
                        class="form-select"
                    >
                        <option :value="undefined">
                            {{ t('phaseN.asc') }}
                        </option>
                        <option value="desc">{{ t('phaseN.desc') }}</option>
                    </select>
                </div>
                <template v-for="selector in selectors" :key="selector.key">
                    <div
                        v-if="selector.allowed"
                        class="col-12 col-sm-6 col-lg-3"
                    >
                        <label
                            class="form-label"
                            :for="`case-${selector.key}`"
                            >{{ t(`phaseN.${selector.label}`) }}</label
                        >
                        <select
                            :id="`case-${selector.key}`"
                            v-model="draft[selector.key]"
                            class="form-select"
                            :disabled="!selector.options"
                        >
                            <option :value="undefined">
                                {{ t('phaseN.all') }}
                            </option>
                            <option
                                v-for="option in selector.options"
                                :key="option.id"
                                :value="option.id"
                            >
                                {{ option.name }}
                            </option>
                        </select>
                    </div>
                </template>
                <div v-if="canViewTags" class="col-12 col-md-6">
                    <label class="form-label" for="case-tags-filter">{{
                        t('phaseN.tags')
                    }}</label>
                    <select
                        id="case-tags-filter"
                        v-model="selectedTags"
                        multiple
                        class="form-select"
                        size="3"
                        :disabled="!catalogs"
                        :aria-invalid="filterIssue"
                        :aria-describedby="
                            filterIssue ? 'case-tags-limit' : undefined
                        "
                    >
                        <option
                            v-for="tag in catalogs?.tags"
                            :key="tag.id"
                            :value="tag.id"
                        >
                            {{ tag.name }}
                        </option>
                    </select>
                    <p
                        v-if="filterIssue"
                        id="case-tags-limit"
                        class="text-danger"
                        role="alert"
                    >
                        {{ t('phaseN.tagFilterLimit') }}
                    </p>
                </div>
                <p
                    v-if="
                        !canViewTags ||
                        selectors.some((selector) => !selector.allowed)
                    "
                    class="mb-0"
                >
                    {{ t('phaseN.limitedFilters') }}
                </p>
                <div v-if="catalogError" class="col-12" role="alert">
                    {{ errorText(catalogError) }}
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        @click="reloadCatalogs"
                    >
                        {{ t('retry') }}
                    </button>
                </div>
                <div class="col-12 d-flex flex-wrap gap-2">
                    <button type="submit" class="btn btn-outline-primary">
                        {{ t('phaseN.filter') }}
                    </button>
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        @click="clearFilters"
                    >
                        {{ t('phaseN.clearFilters') }}
                    </button>
                </div>
            </form>
            <p v-if="pending" role="status">{{ t('phaseN.loading') }}</p>
            <div v-else-if="error" class="alert alert-danger" role="alert">
                {{ errorText(error) }}
                <button
                    type="button"
                    class="btn btn-outline-secondary"
                    @click="reload"
                >
                    {{ t('retry') }}
                </button>
            </div>
            <p v-else-if="rows.length === 0" role="status">
                {{ t('phaseN.empty') }}
            </p>
            <template v-else>
                <button
                    v-if="!trashed"
                    type="button"
                    class="btn btn-outline-secondary mb-2"
                    @click="exportCases"
                >
                    {{ t('phaseN.exportCsv') }}
                </button>
                <div
                    class="table-responsive"
                    tabindex="0"
                    role="region"
                    :aria-label="t(trashed ? 'phaseN.trash' : 'phaseN.cases')"
                >
                    <table class="table table-striped align-middle">
                        <thead>
                            <tr>
                                <th
                                    v-for="column in [
                                        'code',
                                        'name',
                                        'type',
                                        'requester',
                                        'represented',
                                        'status',
                                        'created',
                                    ]"
                                    :key="column"
                                    scope="col"
                                >
                                    {{ t(`phaseN.${column}`) }}
                                </th>
                                <th v-if="canViewTags" scope="col">
                                    {{ t('phaseN.tags') }}
                                </th>
                                <th v-if="trashed" scope="col">
                                    {{ t('phaseN.trashedAt') }}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="row in visibleRows" :key="row.id">
                                <th scope="row">
                                    <RouterLink
                                        :to="{
                                            name: trashed
                                                ? caseRouteNames.trashed
                                                : caseRouteNames.detail,
                                            params: { id: row.id },
                                        }"
                                        :aria-label="
                                            t('phaseN.openCase', {
                                                code: row.code,
                                            })
                                        "
                                        >{{ row.code }}</RouterLink
                                    >
                                </th>
                                <td>{{ row.name }}</td>
                                <td>{{ row.type.name }}</td>
                                <td>{{ row.requester.name }}</td>
                                <td>
                                    {{
                                        row.represented_client?.name ??
                                        t('phaseN.none')
                                    }}
                                </td>
                                <td>{{ row.status.name }}</td>
                                <td>
                                    <CaseTimestamp :value="row.created_at" />
                                </td>
                                <td v-if="canViewTags">
                                    <CaseTags
                                        v-if="row.tags"
                                        :tags="row.tags"
                                    />
                                </td>
                                <td v-if="trashed && 'deleted_at' in row">
                                    <CaseTimestamp :value="row.deleted_at" />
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
    </section>
</template>
