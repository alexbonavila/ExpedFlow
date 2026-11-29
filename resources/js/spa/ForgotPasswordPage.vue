<script setup lang="ts">
import { computed, inject, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ApiError, apiKey } from './api'
import FeedbackPanel from './FeedbackPanel.vue'
import FormField from './FormField.vue'
import SubmitButton from './SubmitButton.vue'
import { useErrorText } from './use-error-text'

const api = inject(apiKey)
if (!api) throw new Error('API service was not provided')
const { t } = useI18n()
const errorText = useErrorText()
const email = ref('')
const attempted = ref(false)
const pending = ref(false)
const requested = ref(false)
const failure = shallowRef<unknown>()
const emailError = computed(() => {
    if (attempted.value && !email.value.trim()) return t('required')
    if (
        failure.value instanceof ApiError &&
        failure.value.fieldErrors?.has('email')
    )
        return t('emailInvalid')
    return undefined
})

async function submit(): Promise<void> {
    if (pending.value || !api) return
    attempted.value = true
    failure.value = undefined
    if (!email.value.trim()) return

    pending.value = true
    try {
        await api.forgotPassword(email.value)
        requested.value = true
        email.value = ''
    } catch (error) {
        failure.value = error
    } finally {
        pending.value = false
    }
}
</script>

<template>
    <section class="expedflow-auth card">
        <div class="card-body">
            <h1 class="h2 mb-4">{{ t('recovery') }}</h1>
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
                    <FormField
                        v-slot="{ attributes }"
                        :label="t('email')"
                        :error="emailError"
                    >
                        <input
                            v-bind="attributes"
                            v-model="email"
                            class="form-control"
                            type="email"
                            name="email"
                            autocomplete="email"
                            maxlength="255"
                            required
                        />
                    </FormField>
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
        </div>
    </section>
</template>
