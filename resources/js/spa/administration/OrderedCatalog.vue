<script
    setup
    lang="ts"
    generic="Record extends OrderedRecord & { description?: string | null }"
>
import { computed, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '../api'
import FormField from '../FormField.vue'
import SubmitButton from '../SubmitButton.vue'
import type { MessageKey } from '../messages'
import ConfirmAction from './ConfirmAction.vue'
import RequestFeedback from './RequestFeedback.vue'
import { useFieldErrors } from './feedback'
import { moveRecord } from './ordering'
import { useRead, useWrite } from './requests'
import type { OrderedRecord } from './transport'

const props = withDefaults(
    defineProps<{
        title: MessageKey
        createLabel: MessageKey
        deletePrompt: MessageKey
        canManage: boolean
        canRead?: boolean
        descriptions?: boolean
        load: (signal: globalThis.AbortSignal) => Promise<Record[]>
        detail: (id: number, signal: globalThis.AbortSignal) => Promise<Record>
        create: (name: string, description?: string | null) => Promise<Record>
        update: (
            id: number,
            name: string,
            description?: string | null,
        ) => Promise<Record>
        remove: (id: number) => Promise<unknown>
        reorder: (ids: readonly number[]) => Promise<Record[]>
    }>(),
    { canRead: true },
)

const emit = defineEmits<{ select: [record: Record | undefined] }>()
const { t, n, locale } = useI18n()
const titleId = useId()
const detailId = useId()
const detailsHeading = useTemplateRef('detailsHeading')
const selected = ref<number>()
const editor = ref<'create' | 'edit' | 'delete'>()
const name = ref('')
const description = ref('')
const attempted = ref(false)
const announcement = ref('')
const draftOrder = shallowRef<Record[]>()
const list = useRead(
    () => [locale.value, props.canRead],
    (signal) => props.load(signal),
    () => props.canRead !== false,
)
const details = useRead(
    () => [selected.value, locale.value, props.canRead],
    (signal) =>
        selected.value === undefined
            ? Promise.reject(new Error('Missing catalog selection'))
            : props.detail(selected.value, signal),
    () => selected.value !== undefined && props.canRead !== false,
)
const canWrite = computed(() => props.canManage)
const write = useWrite(
    () => {
        list.clear()
        close()
    },
    () => [canWrite.value, props.canRead],
)
const { data, pending: loading, error: listError } = list
const { data: record, pending: loadingDetails, error: detailError } = details
const { pending, error, success, refreshRequired } = write
const visible = computed(() => draftOrder.value ?? data.value ?? [])
const locked = computed(() => pending.value || refreshRequired.value)
const field = useFieldErrors(() => error.value)
const tooLong = computed(
    () =>
        props.descriptions &&
        new globalThis.TextEncoder().encode(description.value).length > 65535,
)
const descriptionError = computed(() =>
    attempted.value && tooLong.value
        ? t('descriptionTooLong')
        : field('description'),
)
const nameError = computed(() =>
    attempted.value && !name.value.trim() ? t('required') : field('name'),
)

watch(
    listError,
    (failure) => {
        if (failure instanceof ApiError && failure.status === 403) close()
    },
    { flush: 'sync' },
)
watch(
    detailError,
    (failure) => {
        if (failure instanceof ApiError && failure.status === 403) list.clear()
    },
    { flush: 'sync' },
)
watch(record, (value) => emit('select', value), { flush: 'sync' })
watch(
    data,
    () => {
        clearOrder()
    },
    { flush: 'sync' },
)
watch(
    canWrite,
    (canManage) => {
        if (!canManage) {
            editor.value = undefined
            clearOrder()
        }
    },
    { flush: 'sync' },
)
watch(
    [selected, editor],
    () => {
        if (selected.value !== undefined || editor.value)
            detailsHeading.value?.focus()
    },
    { flush: 'post' },
)

function clearOrder() {
    draftOrder.value = undefined
    announcement.value = ''
}
function open(id: number) {
    if (locked.value) return
    editor.value = undefined
    selected.value = id
    error.value = undefined
}
function close() {
    editor.value = undefined
    selected.value = undefined
    clearOrder()
}
function edit(mode: 'create' | 'edit' | 'delete') {
    if (!canWrite.value || locked.value || draftOrder.value) return
    if (mode === 'create') selected.value = undefined
    name.value = mode === 'edit' ? (record.value?.name ?? '') : ''
    description.value = mode === 'edit' ? (record.value?.description ?? '') : ''
    attempted.value = false
    error.value = undefined
    success.value = false
    editor.value = mode
}
function move(id: number, step: -1 | 1) {
    if (!canWrite.value || locked.value || editor.value) return
    const reordered = moveRecord(visible.value, id, step)
    if (!reordered) return
    draftOrder.value = reordered.every(
        (item, index) => item.id === data.value?.[index]?.id,
    )
        ? undefined
        : reordered
    const position = reordered.findIndex((item) => item.id === id)
    announcement.value = t('inPosition', {
        name: reordered[position]?.name,
        position: n(position + 1),
    })
}
async function refresh() {
    const refreshed = props.canRead === false || (await list.reload())
    if (refreshed && selected.value !== undefined) {
        if (!data.value?.some(({ id }) => id === selected.value)) close()
        else return details.reload()
    }
    return refreshed
}
async function saveName() {
    if (!canWrite.value) return
    attempted.value = true
    const value = name.value.trim()
    if (!value || tooLong.value) return
    const id = record.value?.id
    const currentDescription = record.value?.description ?? ''
    const nextDescription =
        props.descriptions && description.value !== currentDescription
            ? description.value || null
            : undefined
    if (editor.value === 'create') {
        if (
            await write.run(
                () => props.create(value, nextDescription),
                (result) => {
                    if (props.canRead !== false) selected.value = result.id
                },
            )
        ) {
            editor.value = undefined
            await list.reload()
        }
    } else if (editor.value === 'edit' && id !== undefined) {
        if (
            await write.run(
                () => props.update(id, value, nextDescription),
                (result) => {
                    record.value = result
                },
            )
        ) {
            editor.value = undefined
            await list.reload()
        }
    }
}
async function deleteRecord() {
    const id = record.value?.id
    if (!canWrite.value || id === undefined) return
    if (await write.run(() => props.remove(id))) {
        close()
        await list.reload()
    }
}
async function saveOrder() {
    if (!canWrite.value || !draftOrder.value) return
    const ids = draftOrder.value.map(({ id }) => id)
    const saved = await write.run(
        () => props.reorder(ids),
        (updated) => {
            data.value = updated
        },
    )
    if (!saved && refreshRequired.value) clearOrder()
}
</script>

<template>
    <section class="card card-body mb-3" :aria-labelledby="titleId">
        <div
            class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3"
        >
            <h2 :id="titleId" class="h4">{{ t(title) }}</h2>
            <button
                v-if="canManage && (data || canRead === false)"
                type="button"
                class="btn btn-primary"
                :disabled="locked || !!draftOrder"
                @click="edit('create')"
            >
                {{ t(createLabel) }}
            </button>
        </div>
        <RequestFeedback
            :pending="loading"
            :error="listError"
            :retry="list.reload"
        />
        <RequestFeedback
            :error="error"
            :success="success"
            :refresh-required="refreshRequired"
            :retry="refreshRequired ? () => write.refresh(refresh) : undefined"
        />
        <p v-if="canRead === false">{{ t('templateWriteOnly') }}</p>
        <p v-if="data?.length === 0">{{ t('noRecords') }}</p>
        <ol
            v-if="canRead && visible.length"
            class="list-group list-group-numbered mb-3"
        >
            <li
                v-for="(entry, index) in visible"
                :key="entry.id"
                class="list-group-item d-flex flex-wrap align-items-center gap-2"
            >
                <button
                    type="button"
                    class="btn btn-link text-start text-break p-0 me-auto"
                    :aria-label="t('viewRecord', { name: entry.name })"
                    :aria-pressed="selected === entry.id"
                    :disabled="locked"
                    @click="open(entry.id)"
                >
                    {{ entry.name }}
                </button>
                <template v-if="canManage">
                    <button
                        type="button"
                        class="btn btn-sm btn-outline-primary"
                        :aria-disabled="locked || !!editor || index === 0"
                        :aria-label="t('moveUp', { name: entry.name })"
                        @click="move(entry.id, -1)"
                    >
                        ↑
                    </button>
                    <button
                        type="button"
                        class="btn btn-sm btn-outline-primary"
                        :aria-disabled="
                            locked || !!editor || index === visible.length - 1
                        "
                        :aria-label="t('moveDown', { name: entry.name })"
                        @click="move(entry.id, 1)"
                    >
                        ↓
                    </button>
                </template>
            </li>
        </ol>
        <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
        <div v-if="draftOrder && canManage" class="mb-3">
            <p>{{ t('unsavedOrder') }}</p>
            <div class="d-flex flex-wrap gap-2">
                <button
                    type="button"
                    class="btn btn-primary"
                    :disabled="locked"
                    @click="saveOrder"
                >
                    {{ t('saveOrder') }}
                </button>
                <button
                    type="button"
                    class="btn btn-outline-secondary"
                    :disabled="pending"
                    @click="clearOrder"
                >
                    {{ t('discardOrder') }}
                </button>
            </div>
        </div>
        <section
            v-if="selected !== undefined || editor"
            class="border rounded p-3"
            :aria-labelledby="detailId"
        >
            <h3
                :id="detailId"
                ref="detailsHeading"
                tabindex="-1"
                class="h5 text-break"
            >
                {{
                    record?.name ??
                    t(editor === 'create' ? createLabel : 'recordDetails')
                }}
            </h3>
            <RequestFeedback
                :pending="loadingDetails"
                :error="detailError"
                :retry="details.reload"
            />
            <form
                v-if="canManage && (editor === 'create' || editor === 'edit')"
                novalidate
                @submit.prevent="saveName"
            >
                <FormField
                    v-slot="{ attributes }"
                    :label="t('name')"
                    :error="nameError"
                >
                    <input
                        v-bind="attributes"
                        v-model="name"
                        class="form-control"
                        maxlength="255"
                        required
                        :disabled="locked"
                    />
                </FormField>
                <FormField
                    v-if="descriptions"
                    v-slot="{ attributes }"
                    :label="t('description')"
                    :error="descriptionError"
                >
                    <textarea
                        v-bind="attributes"
                        v-model="description"
                        class="form-control"
                        rows="4"
                        :disabled="locked"
                    />
                </FormField>
                <div class="d-flex flex-wrap gap-2">
                    <SubmitButton
                        :label="t(editor === 'create' ? createLabel : 'save')"
                        :pending-label="t('saving')"
                        :pending="pending"
                        :disabled="locked"
                    />
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        :disabled="pending"
                        @click="editor = undefined"
                    >
                        {{ t('cancel') }}
                    </button>
                </div>
            </form>
            <ConfirmAction
                v-else-if="canManage && editor === 'delete' && record"
                :prompt="t(deletePrompt, { name: record.name })"
                :pending="pending"
                :disabled="locked"
                @confirm="deleteRecord"
                @cancel="editor = undefined"
            />
            <template v-else-if="record">
                <p
                    v-if="record.description"
                    class="expedflow-description text-break"
                >
                    {{ record.description }}
                </p>
                <div v-if="canManage" class="d-flex flex-wrap gap-2">
                    <button
                        type="button"
                        class="btn btn-outline-primary"
                        :disabled="locked || !!draftOrder"
                        @click="edit('edit')"
                    >
                        {{ t('edit') }}
                    </button>
                    <button
                        type="button"
                        class="btn btn-outline-danger"
                        :disabled="locked || !!draftOrder"
                        @click="edit('delete')"
                    >
                        {{ t('delete') }}
                    </button>
                </div>
            </template>
        </section>
    </section>
</template>

<style scoped>
.expedflow-description {
    white-space: pre-wrap;
}
</style>
