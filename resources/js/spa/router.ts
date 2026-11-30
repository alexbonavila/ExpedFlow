import { createRouter, type RouterHistory } from 'vue-router'
import { administrationRoutes } from './administration/routes'
import ForgotPasswordPage from './ForgotPasswordPage.vue'
import LoginPage from './LoginPage.vue'
import ResetPasswordPage from './ResetPasswordPage.vue'
import SimplePage from './SimplePage.vue'

declare module 'vue-router' {
    interface RouteMeta {
        requiresSession?: boolean
        permissions?: readonly string[]
    }
}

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
            ...administrationRoutes.map(({ name, path, permissions }) => ({
                path,
                name,
                component:
                    name === 'users'
                        ? () => import('./administration/UsersPage.vue')
                        : SimplePage,
                props: name === 'users' ? false : { title: name },
                meta: { requiresSession: true, permissions },
                strict: true,
                sensitive: true,
            })),
            {
                path: '/login',
                name: 'login',
                component: LoginPage,
            },
            {
                path: '/forgot-password',
                name: 'forgot',
                component: ForgotPasswordPage,
            },
            {
                path: '/reset-password',
                name: 'reset',
                component: ResetPasswordPage,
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
