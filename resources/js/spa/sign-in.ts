import type { Router } from 'vue-router'
import type { Session } from './session'

export function signInLocation(path: string) {
    return { name: 'login', query: { return: path } }
}

export function safeReturn(router: Router, value: unknown): string {
    if (
        typeof value !== 'string' ||
        !value.startsWith('/app') ||
        /[?#\\]/.test(value)
    )
        return '/app'
    const target = router.resolve(value)
    return target.path === value &&
        target.matched.some(
            (record) => record.path === value && record.meta.requiresSession,
        )
        ? value
        : '/app'
}

export function protectRoutes(router: Router, session: Session): void {
    router.beforeEach(async (to) => {
        if (to.meta.requiresSession === true) {
            const current = await session.resolve(
                session.state.value.status === 'authenticated',
            )
            if (current.status === 'anonymous')
                return signInLocation(safeReturn(router, to.path))
        }

        if (
            to.name === 'login' &&
            (await session.resolve()).status === 'authenticated'
        ) {
            return safeReturn(router, to.query.return)
        }
    })
}
