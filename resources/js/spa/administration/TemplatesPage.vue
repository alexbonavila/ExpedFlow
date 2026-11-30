<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useApi } from '../api'
import FormField from '../FormField.vue'
import { useSession } from '../session'
import OrderedCatalog from './OrderedCatalog.vue'
import RequestFeedback from './RequestFeedback.vue'
import { useRead } from './requests'
import type { TemplateRecord } from './transport'

const { t, locale } = useI18n()
const api = useApi()
const session = useSession()
const typeId = ref<number>()
const selected = shallowRef<TemplateRecord>()
const canRead = computed(() => session.can('task-templates.view'))
const canManage = computed(
    () =>
        session.can('task-templates.manage') &&
        session.can('expedient-types.view'),
)
const { data: types, pending, error, reload } = useRead(locale, api.caseTypes)
const activeType = computed(() =>
    types.value?.find((entry) => entry.id === typeId.value),
)
watch(
    typeId,
    () => {
        selected.value = undefined
    },
    { flush: 'sync' },
)

const templateCatalog = computed(() => {
    const type = activeType.value?.id
    if (type === undefined) return
    return {
        load: (signal: globalThis.AbortSignal) => api.templates(type, signal),
        detail: (id: number, signal: globalThis.AbortSignal) =>
            api.template(type, id, signal),
        create: (name: string, description?: string | null) =>
            api.createTemplate(type, { name, description }),
        update: (id: number, name: string, description?: string | null) =>
            api.updateTemplate(type, id, { name, description }),
        remove: (id: number) => api.deleteTemplate(type, id),
        reorder: (ids: readonly number[]) => api.orderTemplates(type, ids),
    }
})
const checklistCatalog = computed(() => {
    const type = activeType.value?.id
    const template = selected.value
    if (!template || type === undefined || template.expedient_type_id !== type)
        return
    const parent = template.id
    return {
        load: (signal: globalThis.AbortSignal) =>
            api.checklist(type, parent, signal),
        detail: (id: number, signal: globalThis.AbortSignal) =>
            api.checklistItem(type, parent, id, signal),
        create: (name: string) => api.createChecklistItem(type, parent, name),
        update: (id: number, name: string) =>
            api.renameChecklistItem(type, parent, id, name),
        remove: (id: number) => api.deleteChecklistItem(type, parent, id),
        reorder: (ids: readonly number[]) =>
            api.orderChecklist(type, parent, ids),
    }
})

function templateSelected(record?: TemplateRecord) {
    if (!record || record.expedient_type_id === typeId.value)
        selected.value = record
}
</script>

<template>
    <h1 class="h2 mb-3">{{ t('templates') }}</h1>
    <RequestFeedback
        :pending="pending"
        :error="error"
        :empty="types?.length === 0"
        :retry="reload"
    />
    <div v-if="types?.length" class="card card-body mb-3">
        <FormField v-slot="{ attributes }" :label="t('caseType')">
            <select v-bind="attributes" v-model="typeId" class="form-select">
                <option :value="undefined">{{ t('chooseType') }}</option>
                <option
                    v-for="entry in types"
                    :key="entry.id"
                    :value="entry.id"
                >
                    {{ entry.code }} · {{ entry.name }}
                </option>
            </select>
        </FormField>
    </div>
    <OrderedCatalog
        v-if="templateCatalog"
        v-bind="templateCatalog"
        :key="`templates-${typeId}`"
        title="templateCatalog"
        create-label="createTemplate"
        delete-prompt="confirmTemplateDelete"
        :can-manage="canManage"
        :can-read="canRead"
        descriptions
        @select="templateSelected"
    />
    <OrderedCatalog
        v-if="checklistCatalog"
        v-bind="checklistCatalog"
        :key="`checklist-${selected?.id}`"
        title="checklist"
        create-label="createChecklistItem"
        delete-prompt="confirmChecklistDelete"
        :can-manage="canManage"
    />
</template>
