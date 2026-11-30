<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSession } from '../session'
import { useErrorText } from '../use-error-text'
import CaseTags from './CaseTags.vue'
import CaseMembership from './CaseMembership.vue'
import CaseTimestamp from './CaseTimestamp.vue'
import { access, caseRouteNames, parseId } from './contracts'
import { useCaseAccess, useCasesApi, useScopedRead } from './scope'

const props = defineProps<{ id: string }>()
const { t } = useI18n()
const errorText = useErrorText()
const api = useCasesApi()
const session = useSession()
const { scope, denied, reject, retry } = useCaseAccess(() =>
    session.can(access.cases),
)
const caseId = computed(() => parseId(props.id))
const readScope = computed(() =>
    caseId.value && scope.value ? `${scope.value}:${caseId.value}` : undefined,
)
const {
    data: entry,
    pending,
    error,
    reload,
} = useScopedRead(
    readScope,
    (signal) => {
        const id = caseId.value
        if (id === undefined) throw new Error('Case ID was not available')
        return api.detail(
            id,
            { include: session.can(access.tags[0]) ? 'tags' : undefined },
            signal,
        )
    },
    reject,
)
</script>

<template>
    <section>
        <RouterLink :to="{ name: caseRouteNames.cases }">{{
            t('phaseN.returnToCases')
        }}</RouterLink>
        <h1>
            {{
                entry ? `${entry.code} · ${entry.name}` : t('phaseN.caseDetail')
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
                <dd
                    class="col-sm-9"
                    style="white-space: pre-wrap; overflow-wrap: anywhere"
                >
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
                <template v-if="entry.tags">
                    <dt class="col-sm-3">{{ t('phaseN.tags') }}</dt>
                    <dd class="col-sm-9"><CaseTags :tags="entry.tags" /></dd>
                </template>
            </dl>
            <template v-if="entry">
                <RouterLink
                    v-if="session.can(access.update)"
                    :to="{
                        name: caseRouteNames.edit,
                        params: { id: entry.id },
                    }"
                    class="btn btn-outline-primary mb-3"
                    >{{ t('phaseN.editCase') }}</RouterLink
                >
                <CaseMembership
                    v-if="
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
            </template>
        </template>
    </section>
</template>
