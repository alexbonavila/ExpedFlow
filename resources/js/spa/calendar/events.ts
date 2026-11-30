import type { EventInput } from '@fullcalendar/vue3'
import type { CalendarTask } from './requests'

export function calendarEvent(task: CalendarTask, url: string): EventInput {
    return {
        id: String(task.id),
        title: task.name,
        url,
        start:
            task.scheduled_time === null
                ? task.scheduled_date
                : `${task.scheduled_date}T${task.scheduled_time}`,
        allDay: task.all_day,
    }
}

export function calendarTimeLabel(time: string): string {
    return time.endsWith(':00') ? time.slice(0, 5) : time
}
