<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import TextField from '../TextField.vue'
import FormActions from '../FormActions.vue'
import { validAccountPassword } from './account-validation'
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
const validPassword = computed(() => validAccountPassword(password.value))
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
            <TextField
                :label="t('newPassword')"
                :error="
                    attempted && !validPassword
                        ? t('passwordLength')
                        : field('password', 'passwordInvalid')
                "
                v-model="password"
                type="password"
                autocomplete="new-password"
                required
            />
            <TextField
                :label="t('confirmPassword')"
                :error="
                    attempted && mismatch
                        ? t('passwordMismatch')
                        : field('password_confirmation')
                "
                v-model="confirmation"
                type="password"
                autocomplete="new-password"
                required
            />
        </fieldset>
        <FormActions
            :label="t('replacePassword')"
            :pending="busy"
            :disabled="disabled"
            @cancel="emit('cancel')"
        />
    </form>
</template>
