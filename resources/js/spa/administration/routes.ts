export const administrationRoutes = [
    {
        name: 'users',
        path: '/app/administration/users',
        permissions: ['users.manage'],
    },
    {
        name: 'roles',
        path: '/app/administration/roles',
        permissions: [],
        anyPermissions: ['roles.manage', 'roles.assign'],
    },
    {
        name: 'statuses',
        path: '/app/administration/statuses',
        permissions: ['statuses.view'],
    },
    {
        name: 'templates',
        path: '/app/templates',
        permissions: ['expedient-types.view'],
        anyPermissions: ['task-templates.view', 'task-templates.manage'],
    },
    {
        name: 'audit',
        path: '/app/administration/audit',
        permissions: ['audit.view'],
    },
] as const

export type AdministrationPage = (typeof administrationRoutes)[number]['name']

export function allowed(
    permissions: readonly string[] | undefined,
    can: (permission: string) => boolean,
    anyPermissions?: readonly string[],
): boolean {
    return (
        (permissions?.every(can) ?? true) && (anyPermissions?.some(can) ?? true)
    )
}
