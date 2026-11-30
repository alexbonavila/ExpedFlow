import { createRouter, type RouterHistory } from 'vue-router'
import { administrationRoutes } from './administration/routes'
import { caseBoardRoute } from './boards/routes'
import { calendarRoute } from './calendar/routes'
import { taskRoute } from './tasks/contracts'
import { caseRouteRecords } from './cases/routes'
import ForgotPasswordPage from './ForgotPasswordPage.vue'
import LoginPage from './LoginPage.vue'
import ResetPasswordPage from './ResetPasswordPage.vue'
import { taskRoutes } from './tasks/routes'
import SimplePage from './SimplePage.vue'

const pages = {
    users: () => import('./administration/UsersPage.vue'),
    roles: () => import('./administration/RolesPage.vue'),
    statuses: () => import('./administration/StatusesPage.vue'),
    templates: () => import('./administration/TemplatesPage.vue'),
    audit: () => import('./administration/AuditPage.vue'),
} as const

declare module 'vue-router' {
    interface RouteMeta {
        requiresSession?: boolean
        permissions?: readonly string[]
        anyPermissions?: readonly string[]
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
            ...caseRouteRecords,
            caseBoardRoute,
            ...taskRoutes,
            calendarRoute(({ id }) => ({
                name: taskRoute.detail,
                params: { taskId: id },
            })),
            ...administrationRoutes.map((entry) => {
                const { name, path, permissions } = entry
                return {
                    path,
                    name,
                    component: pages[name],
                    meta: {
                        requiresSession: true,
                        permissions,
                        anyPermissions:
                            'anyPermissions' in entry
                                ? entry.anyPermissions
                                : undefined,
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
