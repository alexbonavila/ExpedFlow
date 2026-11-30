<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import FormField from '../FormField.vue'
import SubmitButton from '../SubmitButton.vue'
import { useFieldErrors } from './feedback'

const props = defineProps<{
    busy: boolean
    disabled: boolean
    failure?: unknown
}>()
const emit = defineEmits<{
    save: [password: string, confirmation: string]
    cancel: []
}>()
const { t } = useI18n()
const password = ref('')
const confirmation = ref('')
const attempted = ref(false)
const field = useFieldErrors(() => props.failure)
const validPassword = computed(
    () =>
        [...password.value].length >= 12 && [...password.value].length <= 1024,
)
const mismatch = computed(() => password.value !== confirmation.value)

function clear() {
    password.value = ''
    confirmation.value = ''
}
function submit() {
    if (props.busy || props.disabled) return
    attempted.value = true
    if (!validPassword.value || mismatch.value) return
    emit('save', password.value, confirmation.value)
    clear()
    attempted.value = false
}
onScopeDispose(clear)
</script>

<template>
    <p>{{ t('passwordRevocation') }}</p>
    <form novalidate @submit.prevent="submit">
        <fieldset :disabled="busy || disabled">
            <FormField
                v-slot="{ attributes }"
                :label="t('newPassword')"
                :error="
                    attempted && !validPassword
                        ? t('passwordLength')
                        : field('password', 'passwordInvalid')
                "
            >
                <input
                    v-bind="attributes"
                    v-model="password"
                    class="form-control"
                    type="password"
                    autocomplete="new-password"
                    required
                />
            </FormField>
            <FormField
                v-slot="{ attributes }"
                :label="t('confirmPassword')"
                :error="
                    attempted && mismatch
                        ? t('passwordMismatch')
                        : field('password_confirmation')
                "
            >
                <input
                    v-bind="attributes"
                    v-model="confirmation"
                    class="form-control"
                    type="password"
                    autocomplete="new-password"
                    required
                />
            </FormField>
        </fieldset>
        <div class="d-flex flex-wrap gap-2">
            <SubmitButton
                :label="t('replacePassword')"
                :pending-label="t('saving')"
                :pending="busy"
                :disabled="disabled"
            />
            <button
                type="button"
                class="btn btn-outline-secondary"
                :disabled="busy"
                @click="emit('cancel')"
            >
                {{ t('cancel') }}
            </button>
        </div>
    </form>
</template>
