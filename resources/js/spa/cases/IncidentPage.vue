<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSession } from '../session'
import { useErrorText } from '../use-error-text'
import { access, caseRouteNames, isCaseCode, parseId } from './contracts'
import {
    incidentFilterOperations,
    incidentFilterTypes,
    type Incident,
    type IncidentQuery,
} from './decoders'
import CasePagination from './CasePagination.vue'
import CaseTimestamp from './CaseTimestamp.vue'
import { paginate } from './pagination'
import { useCaseAccess, useCasesApi, useScopedRead } from './scope'

const props = defineProps<{ id?: string }>()
const { t, locale } = useI18n()
const errorText = useErrorText()
const api = useCasesApi()
const session = useSession()
const detail = computed(() => props.id !== undefined)
const id = computed(() => parseId(props.id))
const { scope, denied, reject, retry } = useCaseAccess(() =>
    session.can(access.incidents),
)
const readScope = computed(() => {
    if (!scope.value) return undefined
    if (!detail.value) return `${scope.value}:list`
    return id.value ? `${scope.value}:${id.value}` : undefined
})
const draft = reactive<IncidentQuery>({})
const filter = shallowRef<IncidentQuery>({})
const invalidCode = ref(false)

watch(
    readScope,
    () => {
        Object.assign(draft, {
            case_code: '',
            type: undefined,
            operation: undefined,
        })
        filter.value = {}
        invalidCode.value = false
    },
    { flush: 'sync' },
)

const { data, pending, error, reload } = useScopedRead<Incident[]>(
    readScope,
    async (signal) => {
        if (id.value) return [await api.incident(id.value, signal)]
        return api.incidents(filter.value, signal)
    },
    reject,
)
watch(locale, () => {
    void reload()
})

const rows = computed(() => data.value ?? [])
const incident = computed(() => (detail.value ? rows.value[0] : undefined))
const { page, pages, visibleRows } = paginate(() => rows.value)

function applyFilters() {
    const { case_code, operation, type } = draft
    invalidCode.value = !!case_code && !isCaseCode(case_code)
    if (invalidCode.value) return
    filter.value = { case_code, operation, type }
    page.value = 1
    void reload()
}
</script>

<template>
    <section>
        <RouterLink v-if="detail" :to="{ name: caseRouteNames.incidents }">{{
            t('phaseN.backToIncidents')
        }}</RouterLink>
        <h1>
            {{
                id && detail
                    ? t('phaseN.incidentDetail', { id })
                    : t('phaseN.incidents')
            }}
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
            <form
                v-if="!detail"
                class="row g-2 align-items-start mb-3"
                @submit.prevent="applyFilters"
            >
                <div class="col-sm-4">
                    <label for="incident-code" class="form-label">{{
                        t('phaseN.caseCodeSnapshot')
                    }}</label>
                    <input
                        id="incident-code"
                        v-model="draft.case_code"
                        inputmode="numeric"
                        maxlength="9"
                        class="form-control"
                        :aria-invalid="invalidCode"
                        :aria-describedby="
                            invalidCode ? 'incident-code-error' : undefined
                        "
                    />
                    <p
                        v-if="invalidCode"
                        id="incident-code-error"
                        class="text-danger"
                        role="alert"
                    >
                        {{ t('phaseN.caseCodeInvalid') }}
                    </p>
                </div>
                <div class="col-sm-4">
                    <label for="incident-operation" class="form-label">{{
                        t('phaseN.operation')
                    }}</label>
                    <select
                        id="incident-operation"
                        v-model="draft.operation"
                        class="form-select"
                    >
                        <option :value="undefined">
                            {{ t('phaseN.all') }}
                        </option>
                        <option
                            v-for="operation in incidentFilterOperations"
                            :key="operation"
                            :value="operation"
                        >
                            {{ t(`phaseN.${operation}`) }}
                        </option>
                    </select>
                </div>
                <div class="col-sm-4">
                    <label for="incident-type" class="form-label">{{
                        t('phaseN.incidentType')
                    }}</label>
                    <select
                        id="incident-type"
                        v-model="draft.type"
                        class="form-select"
                    >
                        <option :value="undefined">
                            {{ t('phaseN.all') }}
                        </option>
                        <option
                            v-for="type in incidentFilterTypes"
                            :key="type"
                            :value="type"
                        >
                            {{ t(`phaseN.${type}`) }}
                        </option>
                    </select>
                </div>
                <div class="col-12">
                    <button type="submit" class="btn btn-outline-primary">
                        {{ t('phaseN.filter') }}
                    </button>
                </div>
            </form>
            <p v-if="detail && !id" role="status">{{ t('notFound') }}</p>
            <p v-else-if="pending" role="status">{{ t('phaseN.loading') }}</p>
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
            <dl v-else-if="incident" class="row">
                <dt class="col-sm-3">{{ t('phaseN.operation') }}</dt>
                <dd class="col-sm-9">
                    {{ t(`phaseN.${incident.operation}`) }}
                </dd>
                <dt class="col-sm-3">{{ t('phaseN.incidentType') }}</dt>
                <dd class="col-sm-9">{{ t(`phaseN.${incident.type}`) }}</dd>
                <dt class="col-sm-3">{{ t('phaseN.message') }}</dt>
                <dd class="col-sm-9">{{ incident.message }}</dd>
                <dt class="col-sm-3">{{ t('phaseN.created') }}</dt>
                <dd class="col-sm-9">
                    <CaseTimestamp :value="incident.created_at" />
                </dd>
                <dt class="col-sm-3">{{ t('phaseN.caseCodeSnapshot') }}</dt>
                <dd class="col-sm-9">
                    {{ incident.case_code ?? t('phaseN.none') }}
                </dd>
                <dt class="col-sm-3">{{ t('phaseN.caseId') }}</dt>
                <dd class="col-sm-9">
                    {{ incident.case_id ?? t('phaseN.none') }}
                </dd>
                <dt class="col-sm-3">{{ t('phaseN.actorId') }}</dt>
                <dd class="col-sm-9">
                    {{ incident.actor_id ?? t('phaseN.none') }}
                </dd>
            </dl>
            <p v-else-if="rows.length === 0" role="status">
                {{ t('phaseN.empty') }}
            </p>
            <template v-else>
                <div
                    class="table-responsive"
                    tabindex="0"
                    role="region"
                    :aria-label="t('phaseN.incidents')"
                >
                    <table class="table table-striped">
                        <thead>
                            <tr>
                                <th
                                    v-for="column in [
                                        'id',
                                        'operation',
                                        'incidentType',
                                        'message',
                                        'caseCodeSnapshot',
                                        'created',
                                    ]"
                                    :key="column"
                                    scope="col"
                                >
                                    {{ t(`phaseN.${column}`) }}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="row in visibleRows" :key="row.id">
                                <th scope="row">
                                    <RouterLink
                                        :to="{
                                            name: caseRouteNames.incident,
                                            params: { id: row.id },
                                        }"
                                        :aria-label="
                                            t('phaseN.viewIncident', {
                                                id: row.id,
                                            })
                                        "
                                        >{{ row.id }}</RouterLink
                                    >
                                </th>
                                <td>{{ t(`phaseN.${row.operation}`) }}</td>
                                <td>{{ t(`phaseN.${row.type}`) }}</td>
                                <td>{{ row.message }}</td>
                                <td>{{ row.case_code ?? t('phaseN.none') }}</td>
                                <td>
                                    <CaseTimestamp :value="row.created_at" />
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
