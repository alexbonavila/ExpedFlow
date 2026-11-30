import 'admin-lte/dist/css/adminlte.min.css'
import './theme.css'
import { createApp, shallowRef, watch } from 'vue'
import { createI18n } from 'vue-i18n'
import { createWebHistory } from 'vue-router'
import { apiKey, createApiClient } from './api'
import App from './App.vue'
import { boardMessages } from './boards/messages'
import { calendarApiKey } from './calendar/requests'
import { calendarMessages } from './calendar/messages'
import { casesMessages } from './cases/messages'
import { casesApiKey } from './cases/scope'
import { casesWorkspaceKey, createCasesWorkspace } from './cases/workspace'
import { isLocale, type Locale } from './locale'
import {
    anonymousLocaleKey,
    readAnonymousLocale,
    rememberAnonymousLocale,
} from './locale-preference'
import { messages } from './messages'
import { captureResetLink, resetLinkKey, type ResetLink } from './reset-link'
import { createAppRouter } from './router'
import { createSession, sessionKey } from './session'
import { protectRoutes } from './sign-in'

const resetLink = shallowRef<ResetLink | null | undefined>(
    captureResetLink(window.location, window.history),
)
window.addEventListener('hashchange', () => {
    if (
        window.location.pathname.replace(/\/$/, '') === '/reset-password' &&
        window.location.hash
    ) {
        resetLink.value =
            captureResetLink(window.location, window.history) ?? null
    }
})
const bladeLocale = document.documentElement.lang
const defaultLocale = isLocale(bladeLocale) ? bladeLocale : 'en'
const i18n = createI18n({
    legacy: false,
    locale: readAnonymousLocale(defaultLocale),
    fallbackLocale: 'en',
    messages: {
        en: {
            ...messages.en,
            ...casesMessages.en,
            ...boardMessages.en,
            ...calendarMessages.en,
        },
        es: {
            ...messages.es,
            ...casesMessages.es,
            ...boardMessages.es,
            ...calendarMessages.es,
        },
        ca: {
            ...messages.ca,
            ...casesMessages.ca,
            ...boardMessages.ca,
            ...calendarMessages.ca,
        },
    },
})

const api = createApiClient(() => i18n.global.locale.value)
function setLocale(locale: Locale): void {
    i18n.global.locale.value = locale
}

const session = createSession(api, setLocale)
watch(
    i18n.global.locale,
    (locale) => {
        document.documentElement.lang = locale
    },
    { immediate: true, flush: 'sync' },
)
watch(session.state, (state) => {
    if (state.status === 'anonymous')
        setLocale(readAnonymousLocale(defaultLocale))
})
const router = createAppRouter(createWebHistory())
router.beforeEach((to) => {
    if (to.name === 'reset' && to.hash) {
        if (window.location.hash) {
            resetLink.value =
                captureResetLink(window.location, window.history) ?? null
        }
        return { name: 'reset', replace: true }
    }
})
protectRoutes(router, session)
createApp(App)
    .provide(sessionKey, session)
    .provide(apiKey, api)
    .provide(casesApiKey, api.cases)
    .provide(calendarApiKey, api.calendar)
    .provide(casesWorkspaceKey, createCasesWorkspace(session))
    .provide(anonymousLocaleKey, (locale) => {
        setLocale(locale)
        rememberAnonymousLocale(locale)
    })
    .provide(resetLinkKey, resetLink)
    .use(i18n)
    .use(router)
    .mount('#expedflow')

function revalidateProtectedPage(): void {
    if (router.currentRoute.value.meta.requiresSession === true) {
        void session.resolve(true)
    }
}

window.addEventListener('focus', revalidateProtectedPage)
window.addEventListener('pageshow', (event) => {
    if (event.persisted) revalidateProtectedPage()
})
