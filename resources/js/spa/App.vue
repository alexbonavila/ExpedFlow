<script setup lang="ts">
import { computed, inject, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { administrationRoutes, allowed } from './administration/routes'
import { ApiError } from './api'
import { caseBoardNavigation } from './boards/routes'
import { calendarNavigation } from './calendar/routes'
import { caseNavigation } from './cases/routes'
import AppShell from './AppShell.vue'
import FeedbackPanel from './FeedbackPanel.vue'
import LanguagePicker from './LanguagePicker.vue'
import type { Locale } from './locale'
import { anonymousLocaleKey } from './locale-preference'
import { useSession } from './session'
import { safeReturn, signInLocation } from './sign-in'
import { useErrorText } from './use-error-text'

const { t, locale } = useI18n<{ message: Record<string, string> }, Locale>()
const chooseAnonymousLocale = inject(anonymousLocaleKey)
const errorText = useErrorText()
const route = useRoute()
const router = useRouter()
const shell = useTemplateRef('shell')
const session = useSession()
const { state, pendingWrite } = session
const actionError = shallowRef<unknown>()
const protectedPage = computed(() => route.meta.requiresSession === true)
const identity = computed(() =>
    state.value.status === 'authenticated' ? state.value.identity : undefined,
)
const denied = computed(
    () =>
        !!identity.value &&
        !allowed(
            route.meta.permissions,
            session.can,
            route.meta.anyPermissions,
        ),
)
const links = computed(() =>
    [
        ...administrationRoutes,
        ...caseNavigation(session.can),
        caseBoardNavigation,
        calendarNavigation,
    ].filter((entry) =>
        allowed(
            entry.permissions,
            session.can,
            'anyPermissions' in entry ? entry.anyPermissions : undefined,
        ),
    ),
)
const sessionError = computed(() => {
    if (state.value.status !== 'error') return
    const error = state.value.error
    return error instanceof ApiError && error.status === 403
        ? errorText(error)
        : t('sessionUnavailable')
})

watch(
    () => route.path,
    (path, previous) => {
        actionError.value = undefined
        if (previous !== '/' || path !== '/login') shell.value?.focusMain()
    },
    { flush: 'post' },
)
watch([protectedPage, state], ([requiresSession, current]) => {
    if (requiresSession && current.status === 'anonymous')
        void router.replace(signInLocation(safeReturn(router, route.path)))
})

async function changeLocale(next: Locale): Promise<void> {
    actionError.value = undefined
    if (!identity.value) {
        chooseAnonymousLocale?.(next)
        return
    }

    try {
        await session.updateLocale(next)
    } catch (error) {
        actionError.value = error
    }
}

async function logout(): Promise<void> {
    actionError.value = undefined
    try {
        if (await session.logout()) await router.replace({ name: 'login' })
    } catch (error) {
        actionError.value = error
    }
}
</script>

<template>
    <AppShell
        ref="shell"
        app-name="ExpedFlow"
        :skip-label="t('skipToMain')"
        :navigation-label="t('navigation')"
        :toggle-label="t('menu')"
        :show-navigation="protectedPage && identity !== undefined"
    >
        <template #navigation>
            <RouterLink
                class="nav-link px-3 py-2 rounded expedflow-home-link"
                :to="{ name: 'home' }"
            >
                {{ t('home') }}
            </RouterLink>
            <RouterLink
                v-for="entry in links"
                :key="entry.name"
                class="nav-link px-3 py-2 rounded expedflow-home-link"
                :to="{ name: entry.name }"
            >
                {{ t('label' in entry ? entry.label : entry.name) }}
            </RouterLink>
        </template>
        <template #controls>
            <LanguagePicker
                :locale="locale"
                :disabled="
                    pendingWrite !== undefined || state.status === 'loading'
                "
                :label="t('language')"
                @change="changeLocale"
            />
            <template v-if="identity">
                <span class="text-break">{{
                    t('signedInAs', { name: identity.name })
                }}</span>
                <button
                    type="button"
                    class="btn btn-outline-secondary"
                    :disabled="pendingWrite !== undefined"
                    @click="logout"
                >
                    {{ t(pendingWrite === 'logout' ? 'loggingOut' : 'logout') }}
                </button>
            </template>
        </template>
        <FeedbackPanel
            v-if="actionError"
            tone="error"
            :message="errorText(actionError)"
        />
        <template v-if="protectedPage && sessionError">
            <FeedbackPanel tone="error" :message="sessionError" />
            <button
                type="button"
                class="btn btn-primary"
                @click="session.resolve(true)"
            >
                {{ t('retry') }}
            </button>
        </template>
        <FeedbackPanel
            v-else-if="
                state.status === 'loading' && (protectedPage || !route.name)
            "
            tone="status"
            :message="t('sessionLoading')"
        />
        <FeedbackPanel
            v-else-if="denied"
            tone="error"
            :message="t('forbidden')"
        />
        <RouterView
            v-else-if="!protectedPage || identity"
            :key="identity?.id"
        />
    </AppShell>
</template>
