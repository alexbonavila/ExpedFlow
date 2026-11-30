<script setup lang="ts">
import FullCalendar, {
    type CalendarOptions,
    type DatesSetInfo,
    type EventClickInfo,
} from '@fullcalendar/vue3'
import dayGridPlugin from '@fullcalendar/vue3/daygrid'
import timeGridPlugin from '@fullcalendar/vue3/timegrid'
import caLocale from '@fullcalendar/vue3/locales/ca'
import esLocale from '@fullcalendar/vue3/locales/es'
import classicThemePlugin from '@fullcalendar/vue3/themes/classic'
import '@fullcalendar/vue3/skeleton.css'
import '@fullcalendar/vue3/themes/classic/theme.css'
import '@fullcalendar/vue3/themes/classic/palette.css'
import { Temporal } from 'temporal-polyfill'
import { computed, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import RequestFeedback from '../administration/RequestFeedback.vue'
import { caseRouteNames } from '../cases/contracts'
import { useCaseAccess, useScopedRead } from '../cases/scope'
import { useSession } from '../session'
import {
    inclusiveVisibleRange,
    localCivilToday,
    type CalendarRange,
} from './civil-date'
import { calendarEvent, calendarTimeLabel } from './events'
import { calendarPermissions, useCalendarApi } from './requests'
import type { CalendarTaskLocation } from './routes'

const props = defineProps<{ taskLocation: CalendarTaskLocation }>()
const api = useCalendarApi()
const session = useSession()
const router = useRouter()
const { locale, t } = useI18n()
const { scope, denied, reject, retry } = useCaseAccess(() =>
    calendarPermissions.every(session.can),
)
const visibleRange = shallowRef<{ owner: string; range: CalendarRange }>()
const range = computed(() => {
    const current = visibleRange.value
    return current?.owner === scope.value ? current?.range : undefined
})
const calendar = useTemplateRef<InstanceType<typeof FullCalendar>>('calendar')
const views = {
    Month: 'dayGridMonth',
    Week: 'timeGridWeek',
    Day: 'timeGridDay',
    Agenda: 'timeGridWeek',
} as const
const view = shallowRef<keyof typeof views>('Month')
const month = shallowRef<Date>()
const initialDate = localCivilToday()
const plugins = [dayGridPlugin, timeGridPlugin, classicThemePlugin]
const locales = [esLocale, caLocale]
const readScope = computed(() =>
    scope.value && range.value
        ? JSON.stringify([scope.value, range.value.from, range.value.to])
        : undefined,
)
const { data, pending, error, reload } = useScopedRead(
    readScope,
    (signal) => api.list(range.value!, signal),
    reject,
)
const tasks = computed(() => (readScope.value ? (data.value ?? []) : []))
const byId = computed(
    () => new Map(tasks.value.map((task) => [String(task.id), task])),
)
function taskTime(id: string): string {
    const time = byId.value.get(id)?.scheduled_time
    return time ? calendarTimeLabel(time) : t('phasePCalendarAllDay')
}
function formatCivilDate(date: string): string {
    return Temporal.PlainDate.from(date).toLocaleString(locale.value, {
        dateStyle: 'full',
    })
}
const monthFormat = computed(
    () =>
        new Intl.DateTimeFormat(locale.value, {
            year: 'numeric',
            month: 'long',
            timeZone: 'UTC',
        }),
)
const period = computed(() => {
    if (view.value === 'Month' && month.value)
        return monthFormat.value.format(month.value)
    if (!range.value) return ''
    const start = formatCivilDate(range.value.from)
    return range.value.from === range.value.to
        ? start
        : `${start} – ${formatCivilDate(range.value.to)}`
})

watch(
    scope,
    () => {
        visibleRange.value = undefined
        month.value = undefined
        view.value = 'Month'
    },
    { flush: 'sync' },
)

function datesSet(info: DatesSetInfo, owner: string | undefined) {
    if (!owner || owner !== scope.value) return
    const visible = inclusiveVisibleRange(info.startStr, info.endStr)
    if (visible?.from !== range.value?.from || visible?.to !== range.value?.to)
        visibleRange.value = visible ? { owner, range: visible } : undefined
    month.value = info.view.currentStart
}

function changeView(next: keyof typeof views) {
    view.value = next
    calendar.value?.getApi().changeView(views[next])
}

function openEvent({ event, jsEvent }: EventClickInfo) {
    const task = byId.value.get(event.id)
    if (!task) {
        jsEvent.preventDefault()
        return
    }
    if (
        jsEvent.ctrlKey ||
        jsEvent.metaKey ||
        jsEvent.shiftKey ||
        jsEvent.altKey ||
        jsEvent.button !== 0
    )
        return
    jsEvent.preventDefault()
    void router.push(props.taskLocation(task))
}

const options = computed<CalendarOptions>(() => {
    const owner = scope.value
    return {
        plugins,
        locales,
        locale: locale.value,
        initialView: views.Month,
        initialDate,
        now: localCivilToday,
        firstDay: 1,
        timeZone: 'UTC',
        headerToolbar: false,
        height: 'auto',
        scrollTime: '00:00:00',
        editable: false,
        selectable: false,
        forceEventDuration: false,
        defaultTimedEventDuration: '00:15:00',
        displayEventEnd: false,
        eventInteractive: true,
        eventTimeFormat: {
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        },
        slotLabelFormat: {
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        },
        allDayText: t('phasePCalendarAllDay'),
        eventOrder: 'start,-allDay,calendarTaskOrder',
        eventOrderStrict: true,
        datesSet: (info) => datesSet(info, owner),
        eventClick: openEvent,
        events: tasks.value.map((task) => ({
            ...calendarEvent(
                task,
                router.resolve(props.taskLocation(task)).href,
            ),
            extendedProps: { calendarTaskOrder: task.id },
        })),
    }
})
</script>

<template>
    <section class="expedflow-calendar" :aria-label="t('phasePCalendar')">
        <h1>{{ t('phasePCalendar') }}</h1>
        <div v-if="denied" class="alert alert-warning" role="alert">
            {{ t('forbidden') }}
            <button
                type="button"
                class="btn btn-outline-secondary"
                @click="retry"
            >
                {{ t('retry') }}
            </button>
        </div>
        <template v-else-if="scope">
            <div
                class="expedflow-actions mb-3"
                role="group"
                :aria-label="t('phasePCalendarViews')"
            >
                <button
                    v-for="(_, key) in views"
                    :key="key"
                    type="button"
                    class="btn btn-outline-primary"
                    :aria-pressed="view === key"
                    @click="changeView(key)"
                >
                    {{ t(`phasePCalendar${key}`) }}
                </button>
            </div>
            <div class="expedflow-actions mb-3">
                <button
                    type="button"
                    class="btn btn-outline-secondary"
                    @click="calendar?.getApi().prev()"
                >
                    {{ t('phasePCalendarPrevious') }}
                </button>
                <button
                    type="button"
                    class="btn btn-outline-secondary"
                    @click="calendar?.getApi().gotoDate(localCivilToday())"
                >
                    {{ t('phasePCalendarToday') }}
                </button>
                <button
                    type="button"
                    class="btn btn-outline-secondary"
                    @click="calendar?.getApi().next()"
                >
                    {{ t('phasePCalendarNext') }}
                </button>
                <button
                    type="button"
                    class="btn btn-outline-secondary"
                    :disabled="!range"
                    @click="reload"
                >
                    {{ t('refreshRecords') }}
                </button>
            </div>
            <h2 aria-live="polite" class="h4">{{ period }}</h2>
            <RequestFeedback
                :pending="pending"
                :error="error"
                :retry="reload"
            />
            <p v-if="data?.length === 0 && !pending" role="status">
                {{ t('phasePCalendarEmpty') }}
            </p>
            <div
                v-show="view !== 'Agenda'"
                class="expedflow-calendar-grid expedflow-table-scroll"
                tabindex="0"
                role="region"
                :aria-label="period || t('phasePCalendar')"
            >
                <FullCalendar :key="scope" ref="calendar" :options="options">
                    <template #eventContent="{ event }">
                        <template v-if="byId.get(event.id)">
                            <span class="expedflow-calendar-event-text">
                                {{ taskTime(event.id) }}
                                {{ event.title }}
                                {{ byId.get(event.id)?.expedient_code }} ·
                                {{ byId.get(event.id)?.expedient_name }}
                            </span>
                        </template>
                    </template>
                </FullCalendar>
            </div>
            <ul v-if="view === 'Agenda' && tasks.length" class="list-group">
                <li
                    v-for="task in tasks"
                    :key="task.id"
                    class="list-group-item"
                >
                    <time :datetime="task.scheduled_date">{{
                        formatCivilDate(task.scheduled_date)
                    }}</time>
                    ·
                    <time
                        v-if="task.scheduled_time !== null"
                        :datetime="task.scheduled_time"
                        >{{ calendarTimeLabel(task.scheduled_time) }}</time
                    >
                    <span v-else>{{ t('phasePCalendarAllDay') }}</span>
                    <div>
                        <RouterLink :to="taskLocation(task)">{{
                            task.name
                        }}</RouterLink>
                        ·
                        <RouterLink
                            :to="{
                                name: caseRouteNames.detail,
                                params: { id: task.expedient_id },
                            }"
                            >{{ task.expedient_code }} ·
                            {{ task.expedient_name }}</RouterLink
                        >
                    </div>
                </li>
            </ul>
        </template>
    </section>
</template>
