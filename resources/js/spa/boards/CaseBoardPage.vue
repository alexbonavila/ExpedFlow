<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import RequestFeedback from '../administration/RequestFeedback.vue'
import { useApi } from '../api'
import { caseRouteNames } from '../cases/contracts'
import { useCaseAccess } from '../cases/scope'
import { useSession } from '../session'
import KanbanBoard from './KanbanBoard.vue'
import { insertionPosition, type MoveIntent } from './ordering'
import { useBoardState } from './use-board-state'

const { t, locale } = useI18n()
const session = useSession()
const api = useApi()
const { scope, reject, denied, retry } = useCaseAccess(
    () => session.can('expedients.view') && session.can('kanban.manage'),
)
const heading = useTemplateRef('heading')
const showHidden = ref(false)
watch(
    scope,
    () => {
        showHidden.value = false
    },
    { flush: 'sync' },
)
const localized = computed(() =>
    scope.value ? JSON.stringify([scope.value, locale.value]) : undefined,
)
const {
    data,
    pending,
    error,
    busy,
    enabled,
    persist,
    refresh,
    writeError,
    saved,
    refreshRequired,
} = useBoardState(localized, api.caseBoard.list, reject, true)
const hiddenCount = computed(
    () =>
        data.value?.flatMap(({ cards }) => cards.filter(({ hidden }) => hidden))
            .length ?? 0,
)
const entries = computed(
    () =>
        new Map(
            data.value?.flatMap(({ cards }) =>
                cards.map((card) => [card.id, card]),
            ),
        ),
)
function canMove(from: number, to: number) {
    return !!scope.value && (from === to || session.can('expedients.update'))
}
async function move(intent: MoveIntent) {
    if (!data.value || !canMove(intent.from, intent.to)) return
    const position = insertionPosition(data.value, intent)
    if (position !== undefined)
        await perform(() => api.caseBoard.move(intent.id, intent.to, position))
}
function setHidden(id: number, hidden: boolean) {
    if (entries.value.get(id)?.hidden === !hidden)
        void perform(() => api.caseBoard.hide(id, hidden))
}
async function perform(write: () => Promise<unknown>) {
    if (await persist(write)) {
        await nextTick()
        heading.value?.focus()
    }
}
</script>

<template>
    <div class="expedflow-page-heading mb-3">
        <h1 ref="heading" tabindex="-1">{{ t('phaseO.caseBoard') }}</h1>
        <button
            type="button"
            class="btn btn-outline-primary"
            :disabled="busy"
            @click="denied ? retry() : refresh()"
        >
            {{ t('refreshRecords') }}
        </button>
    </div>
    <RequestFeedback :pending="pending" :error="error" :retry="refresh" />
    <RequestFeedback
        :error="writeError"
        :success="saved"
        :refresh-required="refreshRequired"
        :retry="refreshRequired ? refresh : undefined"
    />
    <p v-if="denied" role="alert">{{ t('forbidden') }}</p>
    <template v-if="data">
        <button
            type="button"
            class="btn btn-outline-secondary mb-3"
            :aria-expanded="showHidden"
            @click="showHidden = !showHidden"
        >
            {{
                t(showHidden ? 'phaseO.closeHidden' : 'phaseO.showHidden', {
                    count: hiddenCount,
                })
            }}
        </button>
        <ul v-if="showHidden">
            <li
                v-for="card in [...entries.values()].filter(
                    ({ hidden }) => hidden,
                )"
                :key="card.id"
                class="mb-2"
            >
                <RouterLink
                    :to="{
                        name: caseRouteNames.detail,
                        params: { id: card.id },
                    }"
                    >{{ card.code }} {{ card.name }}</RouterLink
                >
                <button
                    type="button"
                    class="btn btn-outline-primary ms-2"
                    :disabled="!enabled"
                    @click="setHidden(card.id, false)"
                >
                    {{ t('phaseO.reveal', { name: card.name }) }}
                </button>
            </li>
        </ul>
        <KanbanBoard
            :columns="data"
            :enabled="enabled"
            :can-move="canMove"
            @move="move"
        >
            <template #card="{ card }">
                <RouterLink
                    :to="{
                        name: caseRouteNames.detail,
                        params: { id: card.id },
                    }"
                    >{{ entries.get(card.id)?.code }}
                    {{ card.name }}</RouterLink
                >
                <button
                    type="button"
                    class="btn btn-outline-secondary ms-2"
                    :disabled="!enabled"
                    @click="setHidden(card.id, true)"
                >
                    {{ t('phaseO.hide', { name: card.name }) }}
                </button>
            </template>
        </KanbanBoard>
    </template>
</template>
