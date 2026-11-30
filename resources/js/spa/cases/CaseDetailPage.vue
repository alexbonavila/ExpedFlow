<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { taskRoute } from '../tasks/contracts'
import { useSession } from '../session'
import { useErrorText } from '../use-error-text'
import CaseTags from './CaseTags.vue'
import CaseMembership from './CaseMembership.vue'
import CaseLifecycle from './CaseLifecycle.vue'
import CaseStoragePanel from './CaseStoragePanel.vue'
import CaseTimestamp from './CaseTimestamp.vue'
import {
    access,
    canReadTrash,
    caseRouteNames,
    parseId,
    type CaseRecord,
    type TrashedCase,
} from './contracts'
import { useCaseAccess, useCasesApi, useScopedRead } from './scope'
import { useCasesWorkspace } from './workspace'

const props = defineProps<{ id: string; trashed?: boolean }>()
const { t, locale } = useI18n()
const router = useRouter()
const workspace = useCasesWorkspace()
const errorText = useErrorText()
const api = useCasesApi()
const session = useSession()
const { scope, denied, reject, retry } = useCaseAccess(() =>
    props.trashed ? canReadTrash(session.can) : session.can(access.cases),
)
const caseId = computed(() => parseId(props.id))
const readScope = computed(() =>
    caseId.value && scope.value
        ? `${scope.value}:${caseId.value}:${props.trashed === true}`
        : undefined,
)
const {
    data: entry,
    pending,
    error,
    reload,
} = useScopedRead<CaseRecord | TrashedCase>(
    readScope,
    (signal) => {
        const id = caseId.value
        if (id === undefined) throw new Error('Case ID was not available')
        const query = {
            include: session.can(access.tags[0])
                ? ('tags' as const)
                : undefined,
        }
        return props.trashed
            ? api.trashed(id, query, signal)
            : api.detail(id, query, signal)
    },
    reject,
)
watch(locale, () => {
    void reload()
})

const messages = {
    softDelete: 'caseRemoved',
    restore: 'caseRestored',
    purge: 'casePurged',
}
function complete(operation: keyof typeof messages) {
    const goToTrash =
        operation === 'softDelete'
            ? canReadTrash(session.can)
            : operation === 'purge' || !session.can(access.cases)
    workspace.announce(goToTrash ? 'trash' : 'active', messages[operation])
    entry.value = undefined
    void router.push({
        name: goToTrash ? caseRouteNames.trash : caseRouteNames.cases,
    })
}
</script>

<template>
    <section>
        <RouterLink
            :to="{
                name: trashed ? caseRouteNames.trash : caseRouteNames.cases,
            }"
            >{{
                t(trashed ? 'phaseN.backToTrash' : 'phaseN.returnToCases')
            }}</RouterLink
        >
        <div v-if="entry && !trashed" class="expedflow-actions mb-2">
            <RouterLink
                v-if="session.can('tasks.view')"
                :to="{ name: taskRoute.board, params: { id } }"
                >{{ t('phaseO.taskBoard') }}</RouterLink
            >
            <RouterLink
                v-if="session.can('tasks.create')"
                :to="{ name: taskRoute.create, params: { id } }"
                >{{ t('phaseO.createTask') }}</RouterLink
            >
        </div>
        <h1>
            {{
                entry
                    ? `${entry.code} · ${entry.name}`
                    : t(trashed ? 'phaseN.trashedCase' : 'phaseN.caseDetail')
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
            <p v-if="!caseId" role="status">{{ t('notFound') }}</p>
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
            <dl v-else-if="entry" class="row">
                <dt class="col-sm-3">{{ t('phaseN.status') }}</dt>
                <dd class="col-sm-9">{{ entry.status.name }}</dd>
                <dt class="col-sm-3">{{ t('phaseN.type') }}</dt>
                <dd class="col-sm-9">
                    {{ entry.type.name }} ({{ entry.type.code }})
                </dd>
                <dt class="col-sm-3">{{ t('phaseN.requester') }}</dt>
                <dd class="col-sm-9">{{ entry.requester.name }}</dd>
                <dt class="col-sm-3">{{ t('phaseN.represented') }}</dt>
                <dd class="col-sm-9">
                    {{ entry.represented_client?.name ?? t('phaseN.none') }}
                </dd>
                <dt class="col-sm-3">{{ t('phaseN.description') }}</dt>
                <dd class="col-sm-9 expedflow-preformatted text-break">
                    {{ entry.description ?? t('phaseN.none') }}
                </dd>
                <dt class="col-sm-3">{{ t('phaseN.created') }}</dt>
                <dd class="col-sm-9">
                    <CaseTimestamp :value="entry.created_at" />
                </dd>
                <dt class="col-sm-3">{{ t('phaseN.updated') }}</dt>
                <dd class="col-sm-9">
                    <CaseTimestamp :value="entry.updated_at" />
                </dd>
                <template v-if="'deleted_at' in entry">
                    <dt class="col-sm-3">{{ t('phaseN.trashedAt') }}</dt>
                    <dd class="col-sm-9">
                        <CaseTimestamp :value="entry.deleted_at" />
                    </dd>
                </template>
                <template v-if="entry.tags">
                    <dt class="col-sm-3">{{ t('phaseN.tags') }}</dt>
                    <dd class="col-sm-9"><CaseTags :tags="entry.tags" /></dd>
                </template>
            </dl>
            <template v-if="entry">
                <RouterLink
                    v-if="!trashed && session.can(access.update)"
                    :to="{
                        name: caseRouteNames.edit,
                        params: { id: entry.id },
                    }"
                    class="btn btn-outline-primary mb-3"
                    >{{ t('phaseN.editCase') }}</RouterLink
                >
                <CaseLifecycle
                    :key="`lifecycle-${entry.id}-${trashed}`"
                    :entry="entry"
                    :trashed="trashed === true"
                    :scope="scope"
                    :reject="reject"
                    @completed="complete"
                />
                <CaseMembership
                    v-if="
                        !trashed &&
                        session.can(access.tags[0]) &&
                        session.can(access.tagAssociation)
                    "
                    :id="entry.id"
                    :scope="scope"
                    :reject="reject"
                    @updated="
                        (tags) => {
                            if (entry) entry = { ...entry, tags }
                        }
                    "
                />
                <CaseStoragePanel
                    v-if="!trashed"
                    :key="entry.id"
                    :id="entry.id"
                    :scope="scope"
                    :reject="reject"
                />
            </template>
        </template>
    </section>
</template>
