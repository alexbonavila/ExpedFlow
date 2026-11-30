<script setup lang="ts">
import { auditEventLabel, auditSubjectLabel } from './labels'
import { useI18n } from 'vue-i18n'
import type { AuditEntry } from './audit-contract'

defineProps<{ entry: AuditEntry; timestamp: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const origins = {
    authenticated: 'auditAuthenticated',
    bootstrap: 'auditBootstrap',
    password_recovery: 'auditRecovery',
} as const
</script>

<template>
    <div class="d-flex flex-wrap justify-content-between gap-2 mb-3">
        <h2 class="h4">{{ t('auditDetail', { id: entry.id }) }}</h2>
        <button
            type="button"
            class="btn btn-outline-secondary"
            @click="emit('close')"
        >
            {{ t('auditCloseEntry') }}
        </button>
    </div>
    <dl class="row">
        <dt class="col-sm-4">{{ t('auditEvent') }}</dt>
        <dd class="col-sm-8">
            {{ auditEventLabel(entry.event, t) }} ·
            <code>{{ entry.event }}</code>
        </dd>
        <dt class="col-sm-4">{{ t('auditTime') }}</dt>
        <dd class="col-sm-8">
            <time :datetime="entry.created_at">{{ timestamp }}</time>
        </dd>
        <dt class="col-sm-4">{{ t('auditActor') }}</dt>
        <dd class="col-sm-8">
            {{
                entry.actor.kind === 'system'
                    ? t('auditSystem')
                    : t('auditUser', { id: entry.actor.id })
            }}
        </dd>
        <dt class="col-sm-4">{{ t('auditOrigin') }}</dt>
        <dd class="col-sm-8">{{ t(origins[entry.actor.origin]) }}</dd>
        <dt class="col-sm-4">{{ t('auditSubject') }}</dt>
        <dd class="col-sm-8">
            {{ auditSubjectLabel(entry.subject.kind, t) }} #{{
                entry.subject.id
            }}
        </dd>
        <dt v-if="entry.case_code" class="col-sm-4">{{ t('auditCase') }}</dt>
        <dd v-if="entry.case_code" class="col-sm-8">
            <code>{{ entry.case_code }}</code>
        </dd>
        <dt class="col-sm-4">{{ t('auditOperation') }}</dt>
        <dd class="col-sm-8 text-break">
            <code>{{ entry.operation_id }}</code>
        </dd>
    </dl>
    <h3 class="h5">{{ t('auditChanges') }}</h3>
    <dl v-if="Object.keys(entry.changes).length">
        <template v-for="(change, field) in entry.changes" :key="field">
            <dt>
                <code>{{ field }}</code>
            </dt>
            <dd v-if="'changed' in change">{{ t('auditChanged') }}</dd>
            <dd v-else class="mb-3">
                <div class="fw-semibold">{{ t('auditBefore') }}</div>
                <pre class="expedflow-preformatted text-break">{{
                    JSON.stringify(change.before, null, 2)
                }}</pre>
                <div class="fw-semibold">{{ t('auditAfter') }}</div>
                <pre class="expedflow-preformatted text-break">{{
                    JSON.stringify(change.after, null, 2)
                }}</pre>
            </dd>
        </template>
    </dl>
    <p v-else>{{ t('auditNoChanges') }}</p>
    <h3 class="h5">{{ t('auditMetadata') }}</h3>
    <pre
        v-if="Object.keys(entry.metadata).length"
        class="expedflow-preformatted text-break"
        >{{ JSON.stringify(entry.metadata, null, 2) }}</pre>
    <p v-else class="mb-0">{{ t('auditNoMetadata') }}</p>
</template>
