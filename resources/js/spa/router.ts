import { createRouter, type RouterHistory } from 'vue-router'
import SimplePage from './SimplePage.vue'

export function createAppRouter(history: RouterHistory) {
    return createRouter({
        history,
        routes: [
            { path: '/', redirect: { name: 'home' } },
            {
                path: '/app',
                name: 'home',
                component: SimplePage,
                props: { title: 'home' },
                meta: { requiresSession: true },
            },
            {
                path: '/login',
                name: 'login',
                component: SimplePage,
                props: { title: 'login' },
            },
            {
                path: '/forgot-password',
                name: 'forgot',
                component: SimplePage,
                props: { title: 'recovery' },
            },
            {
                path: '/reset-password',
                name: 'reset',
                component: SimplePage,
                props: { title: 'reset' },
            },
            {
                path: '/:pathMatch(.*)*',
                name: 'notFound',
                component: SimplePage,
                props: { title: 'notFound' },
            },
        ],
    })
}
