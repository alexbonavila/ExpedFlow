<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ApiError, useApi } from './api'
import AuthPage from './AuthPage.vue'
import FeedbackPanel from './FeedbackPanel.vue'
import TextField from './TextField.vue'
import { resetLinkKey, type ResetLink } from './reset-link'
import { useSession } from './session'
import SubmitButton from './SubmitButton.vue'
import { useErrorText } from './use-error-text'
import { useFieldErrors } from './use-field-errors'
import { useSubmission } from './use-submission'

const api = useApi()
const { t } = useI18n()
const errorText = useErrorText()
const route = useRoute()
const router = useRouter()
const session = useSession()
const inbox = inject(resetLinkKey)
let link: ResetLink | undefined
const validLink = ref(false)
const password = ref('')
const confirmation = ref('')
const attempted = ref(false)
const { pending, failure, run } = useSubmission()
const field = useFieldErrors(() => failure.value)
const passwordError = computed(() => {
    if (attempted.value && !password.value) return t('required')
    return field('password', 'passwordInvalid')
})
const confirmationError = computed(() => {
    if (!attempted.value) return undefined
    if (!confirmation.value) return t('required')
    if (password.value !== confirmation.value) return t('passwordMismatch')
    return undefined
})

function clearLink(): void {
    link = undefined
    validLink.value = false
    password.value = ''
    confirmation.value = ''
}

if (inbox) {
    watch(
        [inbox, pending],
        ([next, submitting]) => {
            if (next === undefined || submitting) return
            clearLink()
            link = next ?? undefined
            validLink.value = link !== undefined
            attempted.value = false
            failure.value = undefined
            inbox.value = undefined
        },
        { immediate: true },
    )
}

onBeforeUnmount(() => {
    clearLink()
    if (inbox) inbox.value = undefined
})

async function submit(): Promise<void> {
    if (pending.value || !link) return
    attempted.value = true
    failure.value = undefined
    if (passwordError.value || confirmationError.value) return

    const credentials = link
    await run(
        async () => {
            await api.resetPassword({
                ...credentials,
                password: password.value,
                password_confirmation: confirmation.value,
            })
            clearLink()
            session.invalidate()
            if (route.name === 'reset')
                await router.replace({
                    name: 'login',
                    state: { passwordReset: true },
                })
        },
        (error) => {
            if (
                error instanceof ApiError &&
                error.code === 'invalid_reset_token'
            )
                clearLink()
        },
    )
}
</script>

<template>
    <AuthPage :title="t('reset')">
        <template v-if="validLink">
            <FeedbackPanel
                v-if="failure"
                tone="error"
                :message="errorText(failure)"
            />
            <form novalidate @submit.prevent="submit">
                <TextField
                    :label="t('newPassword')"
                    :error="passwordError"
                    v-model="password"
                    type="password"
                    name="password"
                    autocomplete="new-password"
                    required
                />
                <TextField
                    :label="t('confirmPassword')"
                    :error="confirmationError"
                    v-model="confirmation"
                    type="password"
                    name="password_confirmation"
                    autocomplete="new-password"
                    required
                />
                <SubmitButton
                    :label="t('savePassword')"
                    :pending-label="t('savingPassword')"
                    :pending="pending"
                />
            </form>
        </template>
        <template v-else>
            <FeedbackPanel tone="error" :message="t('invalidResetLink')" />
            <RouterLink :to="{ name: 'forgot' }">{{
                t('requestRecovery')
            }}</RouterLink>
        </template>
        <RouterLink class="d-block mt-3" :to="{ name: 'login' }">{{
            t('returnToLogin')
        }}</RouterLink>
    </AuthPage>
</template>
