<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BoardColumnView from './BoardColumn.vue'
import type { BoardCard, BoardColumn, MoveIntent } from './ordering'

const props = defineProps<{
    columns: readonly BoardColumn[]
    enabled: boolean
    canMove: (from: number, to: number) => boolean
}>()
defineSlots<{ card(props: { card: BoardCard }): unknown }>()
const emit = defineEmits<{ move: [MoveIntent] }>()
const { t } = useI18n()
const group = useId()
const heading = useTemplateRef('heading')
const selection = ref<{ card: BoardCard; from: number }>()
const destination = ref(0)
const gap = ref(0)
const targets = computed(() =>
    selection.value
        ? props.columns.filter(({ id }) =>
              props.canMove(selection.value?.from ?? 0, id),
          )
        : [],
)
const positions = computed(
    () =>
        (targets.value
            .find(({ id }) => id === destination.value)
            ?.cards.filter(
                ({ id, hidden }) => id !== selection.value?.card.id && !hidden,
            ).length ?? 0) + 1,
)
watch(
    () => props.columns,
    () => {
        selection.value = undefined
    },
)
watch(destination, () => {
    gap.value = 0
})

function choose(card: BoardCard, from: number) {
    selection.value = { card, from }
    destination.value = from
    gap.value = 0
    void nextTick(() => heading.value?.focus())
}

function submit() {
    if (!selection.value || !props.enabled) return
    emit('move', {
        id: selection.value.card.id,
        from: selection.value.from,
        to: destination.value,
        gap: gap.value,
    })
}
</script>

<template>
    <form
        v-if="selection"
        class="border rounded p-3 mb-3"
        @submit.prevent="submit"
    >
        <h2 ref="heading" class="h5" tabindex="-1">
            {{ t('phaseO.move', { name: selection.card.name }) }}
        </h2>
        <div class="expedflow-actions">
            <label
                >{{ t('phaseO.destination') }}
                <select
                    v-model="destination"
                    class="form-select"
                    :disabled="!enabled"
                >
                    <option
                        v-for="target in targets"
                        :key="target.id"
                        :value="target.id"
                    >
                        {{ target.name }}
                    </option>
                </select>
            </label>
            <label
                >{{ t('phaseO.position') }}
                <select v-model="gap" class="form-select" :disabled="!enabled">
                    <option
                        v-for="position in positions"
                        :key="position"
                        :value="position - 1"
                    >
                        {{ position }}
                    </option>
                </select>
            </label>
            <button type="submit" class="btn btn-primary" :disabled="!enabled">
                {{ t('save') }}
            </button>
            <button
                type="button"
                class="btn btn-outline-secondary"
                @click="selection = undefined"
            >
                {{ t('cancel') }}
            </button>
        </div>
    </form>
    <div class="expedflow-board">
        <BoardColumnView
            v-for="column in columns"
            :key="column.id"
            :column="column"
            :columns="columns"
            :group="group"
            :enabled="enabled"
            :can-move="canMove"
            @move="emit('move', $event)"
            @select="choose"
        >
            <template #card="{ card }"
                ><slot name="card" :card="card"
            /></template>
        </BoardColumnView>
    </div>
</template>
