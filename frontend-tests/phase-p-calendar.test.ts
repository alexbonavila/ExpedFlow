import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../resources/js/spa/api'
import CalendarPage from '../resources/js/spa/calendar/CalendarPage.vue'
import {
    inclusiveVisibleRange,
    isCivilDate,
} from '../resources/js/spa/calendar/civil-date'
import { calendarEvent } from '../resources/js/spa/calendar/events'
import { calendarMessages } from '../resources/js/spa/calendar/messages'
import {
    calendarApiKey,
    calendarPermissions,
    createCalendarApi,
    type CalendarTask,
} from '../resources/js/spa/calendar/requests'
import { caseRouteNames } from '../resources/js/spa/cases/contracts'
import { messages } from '../resources/js/spa/messages'
import { createSession, sessionKey } from '../resources/js/spa/session'

const task: CalendarTask = {
    id: 3,
    expedient_id: 2,
    expedient_code: '202600105',
    expedient_name: 'Test case',
    name: 'Midnight <task>',
    scheduled_date: '2028-02-29',
    scheduled_time: '00:00:00',
    all_day: false,
}

describe('calendar civil values and transport', () => {
    it('converts the full exclusive visible range over leap, DST and year boundaries', () => {
        expect(
            inclusiveVisibleRange(
                '2028-02-27T00:00:00Z',
                '2028-03-01T00:00:00Z',
            ),
        ).toEqual({ from: '2028-02-27', to: '2028-02-29' })
        expect(inclusiveVisibleRange('2028-10-29', '2028-10-30')).toEqual({
            from: '2028-10-29',
            to: '2028-10-29',
        })
        expect(inclusiveVisibleRange('2028-12-30', '2029-01-01')).toEqual({
            from: '2028-12-30',
            to: '2028-12-31',
        })
        expect(
            inclusiveVisibleRange('2028-02-29', '2028-02-29'),
        ).toBeUndefined()
        expect(isCivilDate('2027-02-29')).toBe(false)
        expect(isCivilDate('0999-12-31')).toBe(false)
        expect(isCivilDate('2028-02-00')).toBe(false)
    })

    it('maps all-day, midnight and DST wall times without offsets or an event end', () => {
        expect(calendarEvent(task, '/task')).toEqual({
            id: '3',
            title: task.name,
            url: '/task',
            start: '2028-02-29T00:00:00',
            allDay: false,
        })
        expect(
            calendarEvent(
                { ...task, scheduled_time: null, all_day: true },
                '/task',
            ),
        ).toMatchObject({ start: '2028-02-29', allDay: true })
        for (const date of ['2028-03-26', '2028-10-29']) {
            expect(
                calendarEvent(
                    {
                        ...task,
                        scheduled_date: date,
                        scheduled_time: '02:30:00',
                    },
                    '/task',
                ).start,
            ).toBe(`${date}T02:30:00`)
        }
    })

    it('uses only the inclusive range and rejects an entire malformed collection', async () => {
        const controller = new AbortController()
        let payload: unknown = { data: [task] }
        const api = createCalendarApi(async (endpoint, options, decode) => {
            expect(endpoint).toBe('/calendar/tasks')
            expect(options.method).toBe('GET')
            expect(options.status).toBe(200)
            expect(options.query.toString()).toBe(
                'from=2028-02-28&to=2028-03-05',
            )
            expect(options.signal).toBe(controller.signal)
            const decoded = decode(payload)
            if (decoded === undefined) throw new ApiError('malformed')
            return decoded
        })
        const range = { from: '2028-02-28', to: '2028-03-05' }
        await expect(api.list(range, controller.signal)).resolves.toEqual([
            task,
        ])
        for (const corrupt of [
            [task, task],
            [{ ...task, all_day: true }],
            [{ ...task, scheduled_time: '24:00:00' }],
            [{ ...task, scheduled_date: '2028-02-30' }],
            [{ ...task, scheduled_date: '2028-03-06' }],
            [{ ...task, expedient_id: Number.MAX_SAFE_INTEGER + 1 }],
            [{ ...task, expedient_code: '2' }],
        ]) {
            payload = { data: corrupt }
            await expect(
                api.list(range, controller.signal),
            ).rejects.toMatchObject({ kind: 'malformed' })
        }
    })
})

describe('standalone calendar', () => {
    it('renders the graphical calendar and agenda, forwards navigation, and aborts stale ranges', async () => {
        const permissions: string[] = [...calendarPermissions]
        const identity = {
            id: 1,
            name: 'Calendar tester',
            email: 'test@example.test',
            locale: 'en' as const,
            active: true,
            permissions,
        }
        const session = createSession(
            {
                me: async () => identity,
                login: async () => identity,
                logout: async () => 'logged_out',
                updateLocale: async () => identity,
            },
            () => {},
        )
        await session.resolve()
        const pending: {
            range: { from: string; to: string }
            signal?: AbortSignal
            resolve: (tasks: CalendarTask[]) => void
        }[] = []
        const load = vi.fn(
            (range: { from: string; to: string }, signal?: AbortSignal) =>
                new Promise<CalendarTask[]>((resolve) =>
                    pending.push({ range, signal, resolve }),
                ),
        )
        const blank = defineComponent({ template: '<div />' })
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [
                { path: '/', component: blank },
                { path: '/test-task/:id', name: 'test-task', component: blank },
                {
                    path: '/test-case/:id',
                    name: caseRouteNames.detail,
                    component: blank,
                },
            ],
        })
        await router.push('/')
        const i18n = createI18n({
            legacy: false,
            locale: 'en',
            messages: {
                en: { ...messages.en, ...calendarMessages.en },
                es: { ...messages.es, ...calendarMessages.es },
                ca: { ...messages.ca, ...calendarMessages.ca },
            },
        })
        const wrapper = mount(CalendarPage, {
            props: {
                taskLocation: ({ id }) => ({
                    name: 'test-task',
                    params: { id },
                }),
            },
            global: {
                plugins: [router, i18n],
                provide: {
                    [sessionKey]: session,
                    [calendarApiKey]: { list: load },
                },
            },
        })
        try {
            await flushPromises()
            expect(load).toHaveBeenCalledTimes(1)
            const first = pending[0]!
            expect(first.range.from).toMatch(/-\d{2}-\d{2}$/)
            await wrapper
                .get('button[aria-pressed="false"]:last-child')
                .trigger('click')
            await flushPromises()
            expect(first.signal?.aborted).toBe(true)
            const latest = pending.at(-1)!
            const visibleTask = { ...task, scheduled_date: latest.range.from }
            latest.resolve([visibleTask])
            first.resolve([{ ...visibleTask, name: 'Late private row' }])
            await flushPromises()
            expect(wrapper.get('ul a[href="/test-task/3"]').text()).toBe(
                task.name,
            )
            expect(wrapper.get('ul a[href="/test-case/2"]').text()).toContain(
                task.expedient_name,
            )
            expect(wrapper.text()).not.toContain('Late private row')
            i18n.global.locale.value = 'ca'
            await flushPromises()
            expect(wrapper.text()).toContain(calendarMessages.ca.phasePCalendar)
            expect(load).toHaveBeenCalledTimes(2)
            session.invalidate()
            await flushPromises()
            expect(wrapper.find('a[href="/test-task/3"]').exists()).toBe(false)
        } finally {
            wrapper.unmount()
        }
    })
})
