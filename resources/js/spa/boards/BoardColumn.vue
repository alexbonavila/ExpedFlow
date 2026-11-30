<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { BoardCard, BoardColumn, MoveIntent } from './ordering'
import { useSortable } from './use-sortable'

const props = defineProps<{
    column: BoardColumn
    columns: readonly BoardColumn[]
    group: string
    enabled: boolean
    canMove: (from: number, to: number) => boolean
}>()
defineSlots<{ card(props: { card: BoardCard }): unknown }>()
const emit = defineEmits<{ move: [MoveIntent]; select: [BoardCard, number] }>()
const list = useTemplateRef('list')
const { t } = useI18n()
useSortable(list, {
    group: props.group,
    enabled: () => props.enabled,
    revision: () => props.columns,
    canMove: (from, to) => props.canMove(from, to),
    propose: (move) => emit('move', move),
})
</script>

<template>
    <section
        class="expedflow-board-column border rounded p-3"
        :aria-label="column.name"
    >
        <h2 class="h5">{{ column.name }}</h2>
        <ul
            ref="list"
            :data-status-id="column.id"
            class="list-unstyled mb-0 expedflow-board-list"
        >
            <template v-for="card in column.cards" :key="card.id">
                <li
                    v-if="!card.hidden"
                    :data-record-id="card.id"
                    class="border rounded p-2 mb-2"
                >
                    <slot name="card" :card="card" />
                    <div
                        v-if="canMove(column.id, column.id)"
                        class="expedflow-actions mt-2"
                    >
                        <span
                            v-if="enabled"
                            class="expedflow-drag-handle btn btn-outline-secondary"
                            aria-hidden="true"
                            >↕</span
                        >
                        <button
                            type="button"
                            class="btn btn-outline-primary"
                            :disabled="!enabled"
                            @click="emit('select', card, column.id)"
                        >
                            {{ t('phaseO.move', { name: card.name }) }}
                        </button>
                    </div>
                </li>
            </template>
        </ul>
    </section>
</template>
