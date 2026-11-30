import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { expect, it, vi } from 'vitest'
import { allowed } from '../resources/js/spa/administration/routes'
import { useRead, useWrite } from '../resources/js/spa/administration/requests'
import { createSession, sessionKey } from '../resources/js/spa/session'
import { ApiError } from '../resources/js/spa/api'

function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((callback) => {
        resolve = callback
    })
    return { resolve, promise }
}

const identity = {
    id: 1,
    name: 'Test',
    email: 'account@example.test',
    active: true,
    locale: 'en' as const,
    permissions: ['statuses.view'],
}

async function fixture() {
    const api = {
        me: vi.fn().mockResolvedValue(identity),
        login: vi.fn(),
        logout: vi.fn(),
        updateLocale: vi.fn(),
    }
    const session = createSession(api, vi.fn())
    await session.resolve()
    const scope = ref(1)
    const load = vi.fn<(signal: AbortSignal) => Promise<string>>()
    const first = deferred<string>()
    load.mockReturnValueOnce(first.promise).mockResolvedValue('current')
    const mountState = vi.fn(() => {
        const list = useRead(scope, load)
        return { list, write: useWrite(list.clear, scope) }
    })
    const wrapper = mount(
        defineComponent({
            setup() {
                mountState()
                return () => h('div')
            },
        }),
        {
            global: { provide: { [sessionKey]: session } },
        },
    )
    const state = mountState.mock.results[0]?.value
    if (!state) throw new Error('Administration state was not mounted')
    return { ...state, scope, first, load, wrapper, session, api }
}

it('ignores a late response when the selected parent changes', async () => {
    const { list, scope, first, load, wrapper } = await fixture()
    scope.value = 2
    await flushPromises()
    first.resolve('previous')
    await flushPromises()
    expect(load.mock.calls[0]?.[0].aborted).toBe(true)
    expect(list.data.value).toBe('current')
    wrapper.unmount()
})

it('clears forbidden data and revalidates capabilities without invalidating identity', async () => {
    const { list, write, scope, wrapper, session, api } = await fixture()
    scope.value = 2
    await flushPromises()
    api.me.mockResolvedValueOnce({ ...identity, permissions: [] })
    await write.run(() => Promise.reject(new ApiError('forbidden', 403)))
    await flushPromises()
    expect(list.data.value).toBeUndefined()
    expect(session.state.value.status).toBe('authenticated')
    expect(allowed(['statuses.view'], session.can)).toBe(false)
    wrapper.unmount()
})

it('requires fresh state before repeating a write with an uncertain outcome', async () => {
    const { list, write, wrapper } = await fixture()
    const apply = vi.fn()
    const request = vi
        .fn()
        .mockRejectedValueOnce(new ApiError('network'))
        .mockResolvedValueOnce('confirmed')
    expect(await write.run(request, apply)).toBe(false)
    expect(await write.run(request, apply)).toBe(false)
    expect(request).toHaveBeenCalledOnce()
    await write.refresh(list.reload)
    expect(await write.run(request, apply)).toBe(true)
    expect(apply).toHaveBeenCalledWith('confirmed')
    wrapper.unmount()
})
