<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useApi } from '../api'
import { useSession } from '../session'
import OrderedCatalog from './OrderedCatalog.vue'

const { t } = useI18n()
const api = useApi()
const session = useSession()
</script>

<template>
    <h1 class="h2">{{ t('statuses') }}</h1>
    <p>{{ t('statusUsage') }}</p>
    <OrderedCatalog
        title="statusCatalog"
        create-label="createStatus"
        delete-prompt="confirmStatusDelete"
        :can-manage="session.can('statuses.manage')"
        :load="api.statuses"
        :detail="api.status"
        :create="api.createStatus"
        :update="api.renameStatus"
        :remove="api.deleteStatus"
        :reorder="api.orderStatuses"
    />
</template>
