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

test('registers the protected calendar and resolves its callback to the accepted task route', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/app/calendar')
    const route = router.currentRoute.value
    expect(route.name).toBe('phase-p-calendar')
    expect(route.meta).toMatchObject({
        requiresSession: true,
        permissions: ['expedients.view', 'tasks.view', 'calendar.view'],
    })
    expect(
        router.resolve({ name: 'task-detail', params: { taskId: 42 } }).href,
    ).toBe('/app/tasks/42')
    expect(router.resolve('/app/calendar/').name).toBe('notFound')
})
