import type { Router } from 'vue-router'
import type { Session } from './session'

export const signInLocation = { name: 'login', query: { return: '/app' } }

export function protectRoutes(router: Router, session: Session): void {
    router.beforeEach(async (to) => {
        if (to.meta.requiresSession === true) {
            const current = await session.resolve(
                session.state.value.status === 'authenticated',
            )
            if (current.status === 'anonymous') return signInLocation
        }

        if (
            to.name === 'login' &&
            (await session.resolve()).status === 'authenticated'
        ) {
            return { name: 'home' }
        }
    })
}
