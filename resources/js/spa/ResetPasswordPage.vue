<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ApiError, apiKey } from './api'
import FeedbackPanel from './FeedbackPanel.vue'
import FormField from './FormField.vue'
import { resetLinkKey, type ResetLink } from './reset-link'
import { useSession } from './session'
import SubmitButton from './SubmitButton.vue'
import { useErrorText } from './use-error-text'

const api = inject(apiKey)
if (!api) throw new Error('API service was not provided')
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
const pending = ref(false)
const failure = shallowRef<unknown>()
const passwordError = computed(() => {
    if (attempted.value && !password.value) return t('required')
    if (
        failure.value instanceof ApiError &&
        failure.value.fieldErrors?.has('password')
    )
        return t('passwordInvalid')
    return undefined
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
    if (pending.value || !link || !api) return
    attempted.value = true
    failure.value = undefined
    if (passwordError.value || confirmationError.value) return

    pending.value = true
    try {
        await api.resetPassword({
            ...link,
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
    } catch (error) {
        if (error instanceof ApiError && error.code === 'invalid_reset_token')
            clearLink()
        failure.value = error
    } finally {
        pending.value = false
    }
}
</script>

<template>
    <section class="expedflow-auth card">
        <div class="card-body">
            <h1 class="h2 mb-4">{{ t('reset') }}</h1>
            <template v-if="validLink">
                <FeedbackPanel
                    v-if="failure"
                    tone="error"
                    :message="errorText(failure)"
                />
                <form novalidate @submit.prevent="submit">
                    <FormField
                        v-slot="{ attributes }"
                        :label="t('newPassword')"
                        :error="passwordError"
                    >
                        <input
                            v-bind="attributes"
                            v-model="password"
                            class="form-control"
                            type="password"
                            name="password"
                            autocomplete="new-password"
                            required
                        />
                    </FormField>
                    <FormField
                        v-slot="{ attributes }"
                        :label="t('confirmPassword')"
                        :error="confirmationError"
                    >
                        <input
                            v-bind="attributes"
                            v-model="confirmation"
                            class="form-control"
                            type="password"
                            name="password_confirmation"
                            autocomplete="new-password"
                            required
                        />
                    </FormField>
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
        </div>
    </section>
</template>
