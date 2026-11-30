import type { RouteRecordRaw } from 'vue-router'
import { access, caseRouteNames, caseRoutes } from './contracts'

const accessRoutes = {
    clients: { anyPermissions: access.clients },
    types: { anyPermissions: access.types },
    tags: { anyPermissions: access.tags },
    cases: { permissions: [access.cases] },
    create: { permissions: [access.create] },
    detail: { permissions: [access.cases] },
    edit: { permissions: [access.cases, access.update] },
    trash: { anyPermissions: [access.restore, access.purge] },
    trashed: { anyPermissions: [access.restore, access.purge] },
    incidents: { permissions: [access.incidents] },
    incident: { permissions: [access.incidents] },
} as const

const catalog = () => import('./CatalogPage.vue')
const list = () => import('./CaseListPage.vue')
const detail = () => import('./CaseDetailPage.vue')
const form = () => import('./CaseFormPage.vue')
const incidents = () => import('./IncidentPage.vue')

const navigation = (
    [
        'clients',
        'cases',
        'create',
        'trash',
        'types',
        'tags',
        'incidents',
    ] as const
).map((key) => ({
    name: caseRouteNames[key],
    label: key === 'create' ? 'phaseN.createCase' : `phaseN.${key}`,
    permissions: undefined,
    ...accessRoutes[key],
}))
export function caseNavigation(can: (permission: string) => boolean) {
    return navigation.filter(
        ({ name }) => name !== caseRouteNames.create || !can(access.cases),
    )
}

type CaseRoute = keyof typeof caseRoutes

function route(
    key: CaseRoute,
    component: Extract<RouteRecordRaw, { component: unknown }>['component'],
    props: RouteRecordRaw['props'] = false,
): RouteRecordRaw {
    return {
        path: caseRoutes[key],
        name: caseRouteNames[key],
        component,
        props,
        meta: { requiresSession: true, ...accessRoutes[key] },
        strict: true,
        sensitive: true,
    }
}

export const caseRouteRecords = [
    route('clients', catalog, { catalog: 'clients' }),
    route('types', catalog, { catalog: 'types' }),
    route('tags', catalog, { catalog: 'tags' }),
    route('cases', list),
    route('create', form),
    route('detail', detail, true),
    route('edit', form, true),
    route('trash', list, { trashed: true }),
    route('trashed', detail, (to) => ({ id: to.params.id, trashed: true })),
    route('incidents', incidents),
    route('incident', incidents, true),
]
