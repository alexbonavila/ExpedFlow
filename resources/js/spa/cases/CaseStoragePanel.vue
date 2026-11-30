<script setup lang="ts">
import {
    computed,
    onScopeDispose,
    ref,
    shallowRef,
    useTemplateRef,
    watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { ApiError } from '../api'
import { useSession } from '../session'
import { useErrorText } from '../use-error-text'
import { access, caseRouteNames } from './contracts'
import type { StorageOutcome } from './decoders'
import type { CasesApi } from './requests'
import {
    ambiguousWrite,
    fieldErrors,
    useCasesApi,
    useScopedWrite,
} from './scope'

type UploadFile = Parameters<CasesApi['upload']>[1]
const props = defineProps<{
    id: number
    scope: string
    initial?: StorageOutcome
    reject: (failure: unknown) => void
}>()
const { t } = useI18n()
const errorText = useErrorText()
const session = useSession()
const api = useCasesApi()
const canOperate = computed(() => access.storage.every(session.can))
const operationScope = computed(() =>
    canOperate.value ? `${props.scope}:${props.id}` : undefined,
)
const result = shallowRef(props.initial)
const uploadFailure = shallowRef<StorageOutcome>()
const saved = ref(false)
const selected = shallowRef<UploadFile>()
const fileInput = useTemplateRef('upload-input')
const operation = ref<'retry' | 'upload'>()
const write = useScopedWrite(operationScope, props.reject)
const overDefaultSize = computed(
    () => (selected.value?.size ?? 0) > 25 * 1024 * 1024,
)
const supported = computed(() => {
    if (!selected.value) return false
    const { name, type } = selected.value
    return type
        ? ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(
              type,
          )
        : /\.(?:pdf|jpe?g|png|webp)$/i.test(name)
})
const rateLimited = ref(false)
let timer: ReturnType<typeof globalThis.setTimeout> | undefined

function clearSelection() {
    selected.value = undefined
    if (fileInput.value) fileInput.value.value = ''
}

function clearCooldown() {
    if (timer !== undefined) globalThis.clearTimeout(timer)
    timer = undefined
    rateLimited.value = false
}

watch(
    [operationScope, () => props.id, () => props.initial],
    () => {
        clearSelection()
        clearCooldown()
        result.value = props.initial
        uploadFailure.value = undefined
        saved.value = false
        operation.value = undefined
    },
    { flush: 'sync' },
)
onScopeDispose(clearCooldown)
watch(write.error, (error) => {
    if (
        !(error instanceof ApiError) ||
        error.status !== 429 ||
        !error.retryAfter
    )
        return
    clearCooldown()
    rateLimited.value = true
    timer = globalThis.setTimeout(
        clearCooldown,
        Math.min(error.retryAfter * 1000, 2_147_483_647),
    )
})

function selectFile() {
    selected.value = fileInput.value?.files?.[0]
    uploadFailure.value = undefined
    saved.value = false
    write.reset()
}

function cancelFile() {
    clearSelection()
    uploadFailure.value = undefined
    write.reset()
}

function retryStorage() {
    if (!operationScope.value || write.pending.value) return
    operation.value = 'retry'
    result.value = undefined
    void write.run(
        () => api.retryStorage(props.id),
        (outcome) => {
            result.value = outcome
        },
    )
}

function upload() {
    const file = selected.value
    if (
        !operationScope.value ||
        !file ||
        !supported.value ||
        write.pending.value ||
        rateLimited.value
    )
        return
    operation.value = 'upload'
    saved.value = false
    uploadFailure.value = undefined
    void write.run(
        () => api.upload(props.id, file),
        (outcome) => {
            if (outcome.code === 'upload_saved') {
                saved.value = true
                clearSelection()
            } else {
                uploadFailure.value = outcome
            }
        },
    )
}

const fileErrors = computed(() =>
    operation.value === 'upload' ? fieldErrors(write.error.value, 'file') : [],
)
const error = computed(() => {
    const failure = write.error.value
    if (!failure) return ''
    if (operation.value === 'upload' && ambiguousWrite(failure))
        return t('phaseN.uploadUnknown')
    if (failure instanceof ApiError && failure.status === 413)
        return t('phaseN.uploadTooLarge')
    if (ambiguousWrite(failure)) return t('phaseN.unknownWrite')
    return errorText(failure)
})

function storageMessage(value: StorageOutcome) {
    switch (value.code) {
        case 'storage_ready':
            return t('phaseN.storageReady')
        case 'upload_name_conflict':
            return t('phaseN.uploadDuplicate')
        case 'storage_audit_unrecorded':
            return t('phaseN.auditUnrecorded')
        default:
            return value.message
    }
}
</script>

<template>
    <section :aria-label="t('phaseN.storage')">
        <h2 id="case-storage">{{ t('phaseN.storage') }}</h2>
        <div
            v-if="result"
            :class="
                result.status === 'ready'
                    ? 'alert alert-success'
                    : 'alert alert-warning'
            "
            role="status"
        >
            {{ storageMessage(result) }}
            <RouterLink
                v-if="result.incident_id && session.can(access.incidents)"
                :to="{
                    name: caseRouteNames.incident,
                    params: { id: result.incident_id },
                }"
                class="alert-link ms-2"
            >
                {{ t('phaseN.viewIncident', { id: result.incident_id }) }}
            </RouterLink>
        </div>
        <p v-else>{{ t('phaseN.storageUnknown') }}</p>

        <template v-if="canOperate">
            <button
                type="button"
                class="btn btn-outline-primary mb-3"
                :disabled="write.pending.value"
                @click="retryStorage"
            >
                {{
                    t(
                        write.pending.value && operation === 'retry'
                            ? 'phaseN.pending'
                            : 'phaseN.retryStorage',
                    )
                }}
            </button>
            <form class="mb-3" @submit.prevent="upload">
                <label for="case-upload-input" class="form-label">{{
                    t('phaseN.chooseFile')
                }}</label>
                <input
                    id="case-upload-input"
                    ref="upload-input"
                    type="file"
                    class="form-control"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                    :disabled="write.pending.value"
                    :aria-invalid="
                        (!!selected && !supported) || fileErrors.length > 0
                    "
                    :aria-describedby="
                        fileErrors.length
                            ? 'case-upload-guidance case-upload-errors'
                            : 'case-upload-guidance'
                    "
                    @change="selectFile"
                />
                <p id="case-upload-guidance" class="form-text">
                    {{ t('phaseN.uploadFormats') }}
                    <span v-if="selected && !supported">{{
                        t('phaseN.uploadTypeInvalid')
                    }}</span>
                    <span v-if="overDefaultSize">{{
                        t('phaseN.uploadAboveDefault')
                    }}</span>
                </p>
                <div class="d-flex gap-2">
                    <button
                        type="submit"
                        class="btn btn-primary"
                        :disabled="
                            !selected ||
                            !supported ||
                            write.pending.value ||
                            rateLimited
                        "
                    >
                        {{
                            t(
                                write.pending.value && operation === 'upload'
                                    ? 'phaseN.pending'
                                    : 'phaseN.upload',
                            )
                        }}
                    </button>
                    <button
                        v-if="selected"
                        type="button"
                        class="btn btn-outline-secondary"
                        :disabled="write.pending.value"
                        @click="cancelFile"
                    >
                        {{ t('phaseN.cancel') }}
                    </button>
                </div>
            </form>
            <div v-if="error" class="alert alert-danger" role="alert">
                {{ error }}
                <ul
                    v-if="fileErrors.length"
                    id="case-upload-errors"
                    class="mb-0"
                >
                    <li v-for="message in fileErrors" :key="message">
                        {{ message }}
                    </li>
                </ul>
            </div>
            <div v-if="uploadFailure" class="alert alert-warning" role="alert">
                {{ storageMessage(uploadFailure) }}
                <RouterLink
                    v-if="
                        uploadFailure.incident_id &&
                        session.can(access.incidents)
                    "
                    :to="{
                        name: caseRouteNames.incident,
                        params: { id: uploadFailure.incident_id },
                    }"
                    class="alert-link ms-2"
                >
                    {{
                        t('phaseN.viewIncident', {
                            id: uploadFailure.incident_id,
                        })
                    }}
                </RouterLink>
            </div>
            <p v-if="saved" class="alert alert-success" role="status">
                {{ t('phaseN.uploadSaved') }}
            </p>
        </template>
    </section>
</template>
