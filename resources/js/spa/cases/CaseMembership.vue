<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useErrorText } from '../use-error-text'
import type { CaseTag } from './contracts'
import {
    fieldErrors,
    useCasesApi,
    useScopedRead,
    useScopedWrite,
    ambiguousWrite,
} from './scope'

const props = defineProps<{
    id: number
    scope: string
    reject: (failure: unknown) => void
}>()
const emit = defineEmits<{ updated: [tags: CaseTag[]] }>()
const { t } = useI18n()
const errorText = useErrorText()
const api = useCasesApi()
const scopedId = computed(() => `${props.scope}:${props.id}`)
const selected = ref<number[]>([])
const saved = ref(false)
const { data, pending, error, reload } = useScopedRead(
    scopedId,
    async (signal) => {
        const [tags, membership] = await Promise.all([
            api.tags.list({}, signal),
            api.caseTags(props.id, signal),
        ])
        return { tags, membership }
    },
    props.reject,
)
const write = useScopedWrite(scopedId, props.reject)

watch(
    scopedId,
    () => {
        selected.value = []
        saved.value = false
    },
    { flush: 'sync' },
)
watch(data, (value) => {
    if (value) selected.value = value.membership.map((tag) => tag.id)
})
const options = computed(() => {
    const value = data.value
    if (!value) return []
    const available = new Set(value.tags.map((tag) => tag.id))
    return [
        ...value.tags,
        ...value.membership.filter((tag) => !available.has(tag.id)),
    ]
})

function submit() {
    if (!data.value) return
    saved.value = false
    void write.run(
        () => api.replaceTags(props.id, selected.value),
        (ids) => {
            saved.value = true
            const membership = new Set(ids)
            emit(
                'updated',
                options.value.filter((tag) => membership.has(tag.id)),
            )
        },
    )
}
</script>

<template>
    <section>
        <h2>{{ t('phaseN.tagMembership') }}</h2>
        <p v-if="pending" role="status">{{ t('phaseN.loading') }}</p>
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
        <form v-else-if="data" @submit.prevent="submit">
            <fieldset :disabled="write.pending.value">
                <legend class="visually-hidden">
                    {{ t('phaseN.tagMembership') }}
                </legend>
                <p v-if="options.length === 0">{{ t('phaseN.none') }}</p>
                <label v-for="tag in options" :key="tag.id" class="form-check">
                    <input
                        v-model="selected"
                        type="checkbox"
                        :value="tag.id"
                        class="form-check-input"
                    />
                    <span class="form-check-label">{{ tag.name }}</span>
                </label>
                <button type="submit" class="btn btn-outline-primary mt-2">
                    {{ t('phaseN.saveTags') }}
                </button>
            </fieldset>
            <div
                v-if="write.error.value"
                class="alert alert-danger mt-2"
                role="alert"
            >
                {{
                    ambiguousWrite(write.error.value)
                        ? t('phaseN.unknownWrite')
                        : errorText(write.error.value)
                }}
                <ul
                    v-if="fieldErrors(write.error.value, 'tag_ids').length"
                    class="mb-0"
                >
                    <li
                        v-for="message in fieldErrors(
                            write.error.value,
                            'tag_ids',
                        )"
                        :key="message"
                    >
                        {{ message }}
                    </li>
                </ul>
            </div>
            <p v-if="saved" class="alert alert-success mt-2" role="status">
                {{ t('phaseN.tagsSaved') }}
            </p>
        </form>
    </section>
</template>
