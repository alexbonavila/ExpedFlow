<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { locales, type Locale } from '../locale'
import FormField from '../FormField.vue'
import SubmitButton from '../SubmitButton.vue'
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
        : attempted.value && !/^[^\s@]+@[^\s@]+$/.test(email.value.trim())
          ? t('emailInvalid')
          : field('email', 'emailInvalid'),
)
const passwordError = computed(() =>
    attempted.value && !props.user && !validPassword(password.value)
        ? t('passwordLength')
        : field('password', 'passwordInvalid'),
)

function validPassword(value: string) {
    const length = [...value].length
    return length >= 12 && length <= 1024
}

function submit() {
    if (props.busy || props.disabled) return
    attempted.value = true
    if (
        !name.value.trim() ||
        !/^[^\s@]+@[^\s@]+$/.test(email.value.trim()) ||
        (!props.user && !validPassword(password.value))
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
            <FormField
                v-slot="{ attributes }"
                :label="t('name')"
                :error="nameError"
            >
                <input
                    v-bind="attributes"
                    v-model="name"
                    class="form-control"
                    maxlength="255"
                    required
                    autocomplete="off"
                />
            </FormField>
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
                    maxlength="255"
                    required
                    autocomplete="off"
                />
            </FormField>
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
                    >
                        {{
                            entry === 'es'
                                ? 'Español'
                                : entry === 'ca'
                                  ? 'Català'
                                  : 'English'
                        }}
                    </option>
                </select>
            </FormField>
            <FormField
                v-if="!user"
                v-slot="{ attributes }"
                :label="t('password')"
                :error="passwordError"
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
        </fieldset>
        <div class="d-flex flex-wrap gap-2">
            <SubmitButton
                :label="t(user ? 'save' : 'createUser')"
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
