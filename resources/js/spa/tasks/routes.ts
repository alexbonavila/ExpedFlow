import type { RouteRecordRaw } from 'vue-router'
import {
    taskCreateGrants,
    taskReadGrants,
    taskRoute,
    trashGrants,
} from './contracts'

export const taskRoutes: RouteRecordRaw[] = [
    {
        name: taskRoute.trash,
        path: '/app/cases/:id([1-9][0-9]*)/tasks/trash',
        component: () => import('./TaskTrashPage.vue'),
        props: true,
        strict: true,
        sensitive: true,
        meta: {
            requiresSession: true,
            permissions: taskReadGrants,
            anyPermissions: trashGrants,
        },
    },
    {
        name: taskRoute.board,
        path: '/app/cases/:id([1-9][0-9]*)/tasks',
        component: () => import('./TaskBoardPage.vue'),
        props: true,
        strict: true,
        sensitive: true,
        meta: { requiresSession: true, permissions: taskReadGrants },
    },
    {
        name: taskRoute.create,
        path: '/app/cases/:id([1-9][0-9]*)/tasks/new',
        component: () => import('./TaskCreatePage.vue'),
        props: true,
        strict: true,
        sensitive: true,
        meta: { requiresSession: true, permissions: taskCreateGrants },
    },
    {
        name: taskRoute.detail,
        path: '/app/tasks/:taskId([1-9][0-9]*)',
        component: () => import('./TaskDetailPage.vue'),
        props: true,
        strict: true,
        sensitive: true,
        meta: { requiresSession: true, permissions: taskReadGrants },
    },
]
