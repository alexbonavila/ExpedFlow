<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ApiError } from './api'
import FeedbackPanel from './FeedbackPanel.vue'
import FormField from './FormField.vue'
import { useSession } from './session'
import SubmitButton from './SubmitButton.vue'
import { useErrorText } from './use-error-text'

const { t } = useI18n()
const errorText = useErrorText()
const route = useRoute()
const router = useRouter()
const session = useSession()
const passwordReset = router.options.history.state.passwordReset === true
const busy = session.pendingWrite
const email = ref('')
const password = ref('')
const attempted = ref(false)
const failure = shallowRef<unknown>()
const fields = computed(() =>
    failure.value instanceof ApiError ? failure.value.fieldErrors : undefined,
)
const emailError = computed(() =>
    attempted.value && !email.value.trim()
        ? t('required')
        : fields.value?.has('email')
          ? t('emailInvalid')
          : undefined,
)
const passwordError = computed(() =>
    attempted.value && !password.value
        ? t('required')
        : fields.value?.has('password')
          ? t('passwordInvalid')
          : undefined,
)

async function submit(): Promise<void> {
    if (busy.value) return
    attempted.value = true
    failure.value = undefined
    if (!email.value.trim() || !password.value) return

    try {
        if (
            (await session.login({
                email: email.value,
                password: password.value,
            })) &&
            route.name === 'login'
        ) {
            password.value = ''
            await router.replace({ name: 'home' })
        }
    } catch (error) {
        failure.value = error
    }
}
</script>

<template>
    <section class="expedflow-auth card">
        <div class="card-body">
            <h1 class="h2 mb-4">{{ t('login') }}</h1>
            <FeedbackPanel
                v-if="passwordReset && !attempted"
                tone="status"
                :message="t('passwordReset')"
            />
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
                        autocomplete="username"
                        maxlength="255"
                        required
                    />
                </FormField>
                <FormField
                    v-slot="{ attributes }"
                    :label="t('password')"
                    :error="passwordError"
                >
                    <input
                        v-bind="attributes"
                        v-model="password"
                        class="form-control"
                        type="password"
                        name="password"
                        autocomplete="current-password"
                        required
                    />
                </FormField>
                <SubmitButton
                    :label="t('login')"
                    :pending-label="t('loggingIn')"
                    :pending="busy === 'login'"
                />
            </form>
            <RouterLink class="d-inline-block mt-3" :to="{ name: 'forgot' }">{{
                t('forgotPassword')
            }}</RouterLink>
        </div>
    </section>
</template>
