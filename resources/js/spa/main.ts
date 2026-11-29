import 'admin-lte/dist/css/adminlte.min.css'
import './theme.css'
import { createApp } from 'vue'
import { createI18n } from 'vue-i18n'
import { createWebHistory } from 'vue-router'
import { createApiClient } from './api'
import App from './App.vue'
import { isLocale } from './locale'
import { messages } from './messages'
import { createAppRouter } from './router'
import { createSession, sessionKey } from './session'
import { protectRoutes } from './sign-in'

const initialLocale = document.documentElement.lang
const i18n = createI18n({
    legacy: false,
    locale: isLocale(initialLocale) ? initialLocale : 'en',
    fallbackLocale: 'en',
    messages,
})

const api = createApiClient(() => i18n.global.locale.value)
const session = createSession(api, (locale) => {
    i18n.global.locale.value = locale
})
const router = createAppRouter(createWebHistory())
protectRoutes(router, session)
createApp(App)
    .provide(sessionKey, session)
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
