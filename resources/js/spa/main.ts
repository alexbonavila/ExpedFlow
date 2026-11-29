import 'admin-lte/dist/css/adminlte.min.css'
import { createApp } from 'vue'
import { createI18n } from 'vue-i18n'
import { createWebHistory } from 'vue-router'
import App from './App.vue'
import { isLocale } from './locale'
import { messages } from './messages'
import { createAppRouter } from './router'

const initialLocale = document.documentElement.lang
const i18n = createI18n({
    legacy: false,
    locale: isLocale(initialLocale) ? initialLocale : 'en',
    fallbackLocale: 'en',
    messages,
})

const router = createAppRouter(createWebHistory())
const app = createApp(App).use(i18n).use(router)
void router.isReady().then(() => app.mount('#expedflow'))
