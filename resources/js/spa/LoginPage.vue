<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import AuthPage from './AuthPage.vue'
import FeedbackPanel from './FeedbackPanel.vue'
import TextField from './TextField.vue'
import { useSession } from './session'
import { safeReturn } from './sign-in'
import SubmitButton from './SubmitButton.vue'
import { useErrorText } from './use-error-text'
import { useFieldErrors } from './use-field-errors'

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
const field = useFieldErrors(() => failure.value)
const emailError = computed(() =>
    attempted.value && !email.value.trim()
        ? t('required')
        : field('email', 'emailInvalid'),
)
const passwordError = computed(() =>
    attempted.value && !password.value
        ? t('required')
        : field('password', 'passwordInvalid'),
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
            await router.replace(safeReturn(router, route.query.return))
        }
    } catch (error) {
        failure.value = error
    }
}
</script>

<template>
    <AuthPage :title="t('login')">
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
            <TextField
                :label="t('email')"
                :error="emailError"
                v-model="email"
                type="email"
                name="email"
                autocomplete="username"
                maxlength="255"
                required
            />
            <TextField
                :label="t('password')"
                :error="passwordError"
                v-model="password"
                type="password"
                name="password"
                autocomplete="current-password"
                required
            />
            <SubmitButton
                :label="t('login')"
                :pending-label="t('loggingIn')"
                :pending="busy === 'login'"
            />
        </form>
        <RouterLink class="d-inline-block mt-3" :to="{ name: 'forgot' }">{{
            t('forgotPassword')
        }}</RouterLink>
    </AuthPage>
</template>
