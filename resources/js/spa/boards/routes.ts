import type { RouteRecordRaw } from 'vue-router'

export const caseBoardNavigation = {
    name: 'case-board',
    label: 'phaseO.caseBoard',
    permissions: ['expedients.view', 'kanban.manage'],
}
export const caseBoardRoute: RouteRecordRaw = {
    name: caseBoardNavigation.name,
    path: '/app/board',
    component: () => import('./CaseBoardPage.vue'),
    strict: true,
    sensitive: true,
    meta: {
        requiresSession: true,
        permissions: caseBoardNavigation.permissions,
    },
}
