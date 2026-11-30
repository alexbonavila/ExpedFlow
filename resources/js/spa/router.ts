import { createRouter, type RouterHistory } from 'vue-router'
import { administrationRoutes } from './administration/routes'
import ForgotPasswordPage from './ForgotPasswordPage.vue'
import LoginPage from './LoginPage.vue'
import ResetPasswordPage from './ResetPasswordPage.vue'
import SimplePage from './SimplePage.vue'

const pages = {
    users: () => import('./administration/UsersPage.vue'),
    roles: () => import('./administration/RolesPage.vue'),
    statuses: () => import('./administration/StatusesPage.vue'),
} as const

declare module 'vue-router' {
    interface RouteMeta {
        requiresSession?: boolean
        permissions?: readonly string[]
        anyPermission?: boolean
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
            ...administrationRoutes.map((entry) => {
                const { name, path, permissions } = entry
                const component =
                    name === 'users' || name === 'roles' || name === 'statuses'
                        ? pages[name]
                        : undefined
                return {
                    path,
                    name,
                    component: component ?? SimplePage,
                    props: component ? false : { title: name },
                    meta: {
                        requiresSession: true,
                        permissions,
                        anyPermission: 'any' in entry && entry.any,
                    },
                    strict: true,
                    sensitive: true,
                }
            }),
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
