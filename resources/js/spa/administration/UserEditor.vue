<script setup lang="ts">
import TextField from '../TextField.vue'
import { computed, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { localeNames, locales, type Locale } from '../locale'
import FormField from '../FormField.vue'
import FormActions from '../FormActions.vue'
import { validAccountEmail, validAccountPassword } from './account-validation'
import { useFieldErrors } from './feedback'
import type { UserCreate, UserProfile, UserRecord } from './transport'

const props = defineProps<{
    user?: UserRecord
    busy: boolean
    disabled: boolean
    failure?: unknown
}>()
const emit = defineEmits<{
    create: [input: UserCreate]
    update: [input: Partial<UserProfile>]
    cancel: []
}>()
const { t } = useI18n()
const name = ref(props.user?.name ?? '')
const email = ref(props.user?.email ?? '')
const locale = ref<Locale>(props.user?.locale ?? 'es')
const password = ref('')
const attempted = ref(false)
const field = useFieldErrors(() => props.failure)
const nameError = computed(() =>
    attempted.value && !name.value.trim() ? t('required') : field('name'),
)
const emailError = computed(() =>
    attempted.value && !email.value.trim()
        ? t('required')
        : attempted.value && !validAccountEmail(email.value)
          ? t('emailInvalid')
          : field('email', 'emailInvalid'),
)
const passwordError = computed(() =>
    attempted.value && !props.user && !validAccountPassword(password.value)
        ? t('passwordLength')
        : field('password', 'passwordInvalid'),
)

function submit() {
    if (props.busy || props.disabled) return
    attempted.value = true
    if (
        !name.value.trim() ||
        !validAccountEmail(email.value) ||
        (!props.user && !validAccountPassword(password.value))
    )
        return
    if (!props.user) {
        emit('create', {
            name: name.value.trim(),
            email: email.value.trim(),
            locale: locale.value,
            password: password.value,
        })
        password.value = ''
        attempted.value = false
        return
    }
    const input: Partial<UserProfile> = {}
    if (name.value.trim() !== props.user.name) input.name = name.value.trim()
    if (email.value.trim() !== props.user.email)
        input.email = email.value.trim()
    if (locale.value !== props.user.locale) input.locale = locale.value
    if (Object.keys(input).length) emit('update', input)
}

onScopeDispose(() => {
    password.value = ''
})
</script>

<template>
    <form novalidate @submit.prevent="submit">
        <fieldset :disabled="busy || disabled">
            <TextField
                :label="t('name')"
                :error="nameError"
                v-model="name"
                maxlength="255"
                required
                autocomplete="off"
            />
            <TextField
                :label="t('email')"
                :error="emailError"
                v-model="email"
                type="email"
                maxlength="255"
                required
                autocomplete="off"
            />
            <FormField
                v-slot="{ attributes }"
                :label="t('language')"
                :error="field('locale')"
            >
                <select
                    v-bind="attributes"
                    v-model="locale"
                    class="form-select"
                >
                    <option
                        v-for="entry in locales"
                        :key="entry"
                        :value="entry"
                        :lang="entry"
                    >
                        {{ localeNames[entry] }}
                    </option>
                </select>
            </FormField>
            <TextField
                v-if="!user"
                :label="t('password')"
                :error="passwordError"
                v-model="password"
                type="password"
                autocomplete="new-password"
                required
            />
        </fieldset>
        <FormActions
            :label="t(user ? 'save' : 'createUser')"
            :pending="busy"
            :disabled="disabled"
            @cancel="emit('cancel')"
        />
    </form>
</template>
