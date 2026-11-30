import type { RouteLocationRaw, RouteRecordRaw } from 'vue-router'
import { calendarPermissions, type CalendarTask } from './requests'

export type CalendarTaskLocation = (task: CalendarTask) => RouteLocationRaw

export const calendarPath = '/app/calendar'
export const calendarNavigation = {
    name: 'phase-p-calendar',
    label: 'phasePCalendar',
    permissions: calendarPermissions,
}

export function calendarRoute(
    taskLocation: CalendarTaskLocation,
): RouteRecordRaw {
    return {
        path: calendarPath,
        name: calendarNavigation.name,
        component: () => import('./CalendarPage.vue'),
        props: { taskLocation },
        meta: { requiresSession: true, permissions: calendarPermissions },
        strict: true,
        sensitive: true,
    }
}
