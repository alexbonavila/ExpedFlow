<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { useApi } from './api'
import AuthPage from './AuthPage.vue'
import FeedbackPanel from './FeedbackPanel.vue'
import TextField from './TextField.vue'
import SubmitButton from './SubmitButton.vue'
import { useErrorText } from './use-error-text'
import { useFieldErrors } from './use-field-errors'
import { useSubmission } from './use-submission'

const api = useApi()
const { t } = useI18n()
const errorText = useErrorText()
const email = ref('')
const attempted = ref(false)
const { pending, failure, run } = useSubmission()
const requested = ref(false)
const field = useFieldErrors(() => failure.value)
const emailError = computed(() => {
    if (attempted.value && !email.value.trim()) return t('required')
    return field('email', 'emailInvalid')
})

async function submit(): Promise<void> {
    if (pending.value) return
    attempted.value = true
    failure.value = undefined
    if (!email.value.trim()) return

    await run(async () => {
        await api.forgotPassword(email.value)
        requested.value = true
        email.value = ''
    })
}
</script>

<template>
    <AuthPage :title="t('recovery')">
        <FeedbackPanel
            v-if="requested"
            tone="status"
            :message="t('recoveryRequested')"
        />
        <template v-else>
            <FeedbackPanel
                v-if="failure"
                tone="error"
                :message="errorText(failure)"
            />
            <form novalidate @submit.prevent="submit">
                <TextField
                    :label="t('email')"
                    :error="emailError"
                    v-model="email"
                    type="email"
                    name="email"
                    autocomplete="email"
                    maxlength="255"
                    required
                />
                <SubmitButton
                    :label="t('requestRecovery')"
                    :pending-label="t('requestingRecovery')"
                    :pending="pending"
                />
            </form>
        </template>
        <RouterLink class="d-inline-block mt-3" :to="{ name: 'login' }">{{
            t('returnToLogin')
        }}</RouterLink>
    </AuthPage>
</template>
