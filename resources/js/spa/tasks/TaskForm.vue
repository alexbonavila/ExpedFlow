<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import FormField from '../FormField.vue'
import TextField from '../TextField.vue'
import SubmitButton from '../SubmitButton.vue'
import { useFieldErrors } from '../use-field-errors'
import type { Status } from '../cases/contracts'
import { civilDate, clockTime, type Task, type TaskFields } from './contracts'

const props = defineProps<{
    current?: Task
    statuses: readonly Status[]
    changeStatus: boolean
    pending: boolean
    error: unknown
}>()
const emit = defineEmits<{ save: [TaskFields] }>()
const { t } = useI18n()
const fieldError = useFieldErrors(() => props.error)
const draft = reactive({
    name: props.current?.name ?? '',
    description: props.current?.description ?? '',
    status_id: props.current?.status_id ?? 0,
    scheduled_date: props.current?.scheduled_date ?? '',
    scheduled_time: props.current?.scheduled_time ?? '',
})
const choices = computed(() =>
    props.statuses.length
        ? props.statuses
        : props.current
          ? [props.current.status]
          : [],
)
const dateInput = useTemplateRef('dateInput')
const dateRevision = ref(0)

async function clearSchedule() {
    draft.scheduled_date = ''
    draft.scheduled_time = ''
    // Recreate the native date input to clear WebKit's partial-date validity state.
    dateRevision.value++
    await nextTick()
    dateInput.value?.focus()
}

function submit() {
    if (
        props.pending ||
        !draft.status_id ||
        !draft.name.trim() ||
        (draft.scheduled_date && !civilDate(draft.scheduled_date)) ||
        (draft.scheduled_date &&
            draft.scheduled_time &&
            !clockTime(draft.scheduled_time))
    )
        return
    emit('save', {
        name: draft.name.trim(),
        description: draft.description || null,
        status_id: draft.status_id,
        scheduled_date: draft.scheduled_date || null,
        scheduled_time:
            draft.scheduled_date && draft.scheduled_time
                ? draft.scheduled_time.length === 5
                    ? `${draft.scheduled_time}:00`
                    : draft.scheduled_time
                : null,
    })
}
</script>

<template>
    <form @submit.prevent="submit">
        <fieldset :disabled="pending">
            <TextField
                v-model="draft.name"
                :label="t('name')"
                :error="fieldError('name')"
                required
                maxlength="255"
            />
            <FormField
                v-slot="{ attributes }"
                :label="t('phaseO.description')"
                :error="fieldError('description')"
            >
                <textarea
                    v-bind="attributes"
                    v-model="draft.description"
                    class="form-control"
                />
            </FormField>
            <FormField
                v-slot="{ attributes }"
                :label="t('phaseO.destination')"
                :error="fieldError('status_id')"
            >
                <select
                    v-bind="attributes"
                    v-model="draft.status_id"
                    class="form-select"
                    required
                    :disabled="!changeStatus"
                >
                    <option v-if="!current" :value="0" disabled>
                        {{ t('phaseO.chooseStatus') }}
                    </option>
                    <option
                        v-for="status in choices"
                        :key="status.id"
                        :value="status.id"
                    >
                        {{ status.name }}
                    </option>
                </select>
            </FormField>
            <FormField
                v-slot="{ attributes }"
                :label="t('phaseO.date')"
                :error="fieldError('scheduled_date')"
            >
                <input
                    v-bind="attributes"
                    :key="dateRevision"
                    ref="dateInput"
                    v-model="draft.scheduled_date"
                    type="date"
                    min="1000-01-01"
                    max="9999-12-31"
                    class="form-control"
                />
                <button
                    v-if="draft.scheduled_date || current?.scheduled_date"
                    type="button"
                    class="btn btn-outline-secondary mt-2"
                    @click="clearSchedule"
                >
                    {{ t('phaseO.clearSchedule') }}
                </button>
            </FormField>
            <FormField
                v-slot="{ attributes }"
                :label="t('phaseO.time')"
                :error="fieldError('scheduled_time')"
            >
                <input
                    v-bind="attributes"
                    v-model="draft.scheduled_time"
                    type="time"
                    step="1"
                    class="form-control"
                    :disabled="!draft.scheduled_date"
                />
            </FormField>
            <SubmitButton
                :pending="pending"
                :disabled="!draft.status_id"
                :label="t('save')"
                :pending-label="t('saving')"
            />
        </fieldset>
    </form>
</template>
