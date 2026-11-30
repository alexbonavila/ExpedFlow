<script setup lang="ts">
import RecordTable from '../RecordTable.vue'
import { auditEventLabel, auditSubjectLabel } from './labels'
import { computed, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useApi } from '../api'
import FormField from '../FormField.vue'
import AuditEntryPanel from './AuditEntryPanel.vue'
import PageControls from './PageControls.vue'
import RequestFeedback from './RequestFeedback.vue'
import {
    auditCategories,
    auditEvents,
    auditSubjects,
    type AuditQuery,
} from './audit-contract'
import {
    auditFilters,
    defaultAuditDates,
    type AuditFilters,
} from './audit-filters'
import { useRecordTable } from '../tables/use-record-table'
import { sessionScope } from '../cases/scope'
import { useSession } from '../session'
import { useRead, watchForbidden } from './requests'

const { t, locale } = useI18n()
const api = useApi()
const session = useSession()
const scope = computed(() =>
    session.can('audit.view') ? sessionScope(session.state.value) : undefined,
)
const dates = defaultAuditDates()
const filters = reactive<AuditFilters>({
    ...dates,
    event: '',
    category: '',
    actor_id: '',
    subject_kind: '',
    subject_id: '',
    case_code: '',
})
const attempted = ref(false)
const validated = computed(() => auditFilters(filters))
const query = shallowRef<AuditQuery>(dates)
const selected = ref<number>()
const panel = useTemplateRef('entryPanel')
watch(
    scope,
    () => {
        const range = defaultAuditDates()
        Object.assign(filters, range, {
            event: '',
            category: '',
            actor_id: '',
            subject_kind: '',
            subject_id: '',
            case_code: '',
        })
        attempted.value = false
        selected.value = undefined
        query.value = range
    },
    { flush: 'sync' },
)
const list = useRead(
    () => [scope.value, query.value, locale.value],
    (signal) => api.auditEntries(query.value, signal),
    () => !!scope.value,
)
const detail = useRead(
    () => [scope.value, selected.value, locale.value],
    (signal) =>
        selected.value === undefined
            ? Promise.reject(new Error('Missing audit selection'))
            : api.auditEntry(selected.value, signal),
    () => !!scope.value && selected.value !== undefined,
)
const { data: rows, pending, error, reload } = list
const { data: entry, pending: loadingEntry, error: entryError } = detail
const { page, pages, visible } = useRecordTable({ rows, scope, pageSize: 20 })
const categories = {
    business: 'auditBusiness',
    security: 'auditSecurity',
    storage: 'auditStorage',
} as const
const formatter = computed(
    () =>
        new Intl.DateTimeFormat(locale.value, {
            dateStyle: 'medium',
            timeStyle: 'medium',
            timeZone: 'UTC',
        }),
)
watchForbidden(entryError, list.clear)

watchForbidden(error, () => {
    selected.value = undefined
})

function errorFor(key: keyof AuditFilters) {
    const error = validated.value.errors[key]
    return attempted.value && error ? t(error) : undefined
}
function apply() {
    attempted.value = true
    if (!validated.value.query) return
    selected.value = undefined
    query.value = validated.value.query
}
watch(
    selected,
    (id) => {
        if (id !== undefined) panel.value?.focus()
    },
    { flush: 'post' },
)
</script>

<template>
    <h1 class="h2">{{ t('audit') }}</h1>
    <p>{{ t('auditUtc') }}</p>
    <form class="card card-body mb-3" novalidate @submit.prevent="apply">
        <div class="row">
            <div class="col-sm-6 col-xl-3">
                <FormField
                    v-slot="{ attributes }"
                    :label="t('auditFrom')"
                    :error="errorFor('from')"
                >
                    <input
                        v-bind="attributes"
                        v-model="filters.from"
                        type="date"
                        class="form-control"
                        required
                    />
                </FormField>
            </div>
            <div class="col-sm-6 col-xl-3">
                <FormField
                    v-slot="{ attributes }"
                    :label="t('auditTo')"
                    :error="errorFor('to')"
                >
                    <input
                        v-bind="attributes"
                        v-model="filters.to"
                        type="date"
                        class="form-control"
                        required
                    />
                </FormField>
            </div>
            <div class="col-sm-6 col-xl-3">
                <FormField v-slot="{ attributes }" :label="t('auditEvent')">
                    <select
                        v-bind="attributes"
                        v-model="filters.event"
                        class="form-select"
                    >
                        <option value="">{{ t('auditAll') }}</option>
                        <option
                            v-for="event in auditEvents"
                            :key="event"
                            :value="event"
                        >
                            {{ auditEventLabel(event, t) }}
                        </option>
                    </select>
                </FormField>
            </div>
            <div class="col-sm-6 col-xl-3">
                <FormField v-slot="{ attributes }" :label="t('auditCategory')">
                    <select
                        v-bind="attributes"
                        v-model="filters.category"
                        class="form-select"
                    >
                        <option value="">{{ t('auditAll') }}</option>
                        <option
                            v-for="category in auditCategories"
                            :key="category"
                            :value="category"
                        >
                            {{ t(categories[category]) }}
                        </option>
                    </select>
                </FormField>
            </div>
            <div class="col-sm-6 col-xl-3">
                <FormField
                    v-slot="{ attributes }"
                    :label="t('auditActorId')"
                    :error="errorFor('actor_id')"
                >
                    <input
                        v-bind="attributes"
                        v-model.trim="filters.actor_id"
                        inputmode="numeric"
                        maxlength="16"
                        class="form-control"
                    />
                </FormField>
            </div>
            <div class="col-sm-6 col-xl-3">
                <FormField
                    v-slot="{ attributes }"
                    :label="t('auditSubject')"
                    :error="errorFor('subject_kind')"
                >
                    <select
                        v-bind="attributes"
                        v-model="filters.subject_kind"
                        class="form-select"
                    >
                        <option value="">{{ t('auditAll') }}</option>
                        <option
                            v-for="kind in auditSubjects"
                            :key="kind"
                            :value="kind"
                        >
                            {{ auditSubjectLabel(kind, t) }}
                        </option>
                    </select>
                </FormField>
            </div>
            <div class="col-sm-6 col-xl-3">
                <FormField
                    v-slot="{ attributes }"
                    :label="t('auditSubjectId')"
                    :error="errorFor('subject_id')"
                >
                    <input
                        v-bind="attributes"
                        v-model.trim="filters.subject_id"
                        inputmode="numeric"
                        maxlength="16"
                        class="form-control"
                    />
                </FormField>
            </div>
            <div class="col-sm-6 col-xl-3">
                <FormField
                    v-slot="{ attributes }"
                    :label="t('auditCase')"
                    :error="errorFor('case_code')"
                >
                    <input
                        v-bind="attributes"
                        v-model.trim="filters.case_code"
                        inputmode="numeric"
                        maxlength="9"
                        class="form-control"
                    />
                </FormField>
            </div>
        </div>
        <button type="submit" class="btn btn-primary align-self-start">
            {{ t('applyFilters') }}
        </button>
    </form>
    <section
        v-if="selected !== undefined"
        ref="entryPanel"
        class="card card-body mb-3"
        tabindex="-1"
        :aria-label="t('auditDetail', { id: selected })"
    >
        <RequestFeedback
            :pending="loadingEntry"
            :error="entryError"
            :retry="detail.reload"
        />
        <AuditEntryPanel
            v-if="entry"
            :entry="entry"
            :timestamp="formatter.format(new Date(entry.created_at))"
            @close="selected = undefined"
        />
    </section>
    <RequestFeedback
        :pending="pending"
        :error="error"
        :empty="rows?.length === 0"
        :retry="reload"
    />
    <div v-if="visible.length" class="card card-body">
        <RecordTable :caption="t('audit')">
            <template #head>
                <th scope="col">{{ t('recordId') }}</th>
                <th scope="col">{{ t('auditEvent') }}</th>
                <th scope="col">{{ t('auditCategory') }}</th>
                <th scope="col">{{ t('auditTime') }}</th>
            </template>
            <tr v-for="row in visible" :key="row.id">
                <th scope="row">
                    <button
                        type="button"
                        class="btn btn-link p-0"
                        :aria-label="t('auditViewEntry', { id: row.id })"
                        @click="selected = row.id"
                    >
                        #{{ row.id }}
                    </button>
                </th>
                <td>
                    {{ auditEventLabel(row.event, t) }}<br /><code>{{
                        row.event
                    }}</code>
                </td>
                <td>{{ t(categories[row.category]) }}</td>
                <td>
                    <time :datetime="row.created_at">{{
                        formatter.format(new Date(row.created_at))
                    }}</time>
                </td>
            </tr>
        </RecordTable>
        <PageControls v-model="page" :pages="pages" />
    </div>
</template>
