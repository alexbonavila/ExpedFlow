export const administrationRoutes = [
    {
        name: 'users',
        path: '/app/administration/users',
        permissions: ['users.manage'],
    },
    {
        name: 'roles',
        path: '/app/administration/roles',
        permissions: ['roles.manage', 'roles.assign'],
        any: true,
    },
    {
        name: 'statuses',
        path: '/app/administration/statuses',
        permissions: ['statuses.view'],
    },
    {
        name: 'templates',
        path: '/app/templates',
        permissions: ['expedient-types.view', 'task-templates.view'],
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
    any = false,
): boolean {
    return (
        !permissions || (any ? permissions.some(can) : permissions.every(can))
    )
}
