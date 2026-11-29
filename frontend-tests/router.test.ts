import { expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '../resources/js/spa/router'

test('recognizes direct auth routes, the protected home and unknown UI paths', async () => {
    const router = createAppRouter(createMemoryHistory())
    for (const [path, name] of [
        ['/login', 'login'],
        ['/forgot-password', 'forgot'],
        ['/reset-password', 'reset'],
        ['/app/unknown', 'notFound'],
        ['/', 'home'],
    ]) {
        await router.push(path)
        expect(router.currentRoute.value.name).toBe(name)
        expect(router.currentRoute.value.meta.requiresSession === true).toBe(
            name === 'home',
        )
    }
})
