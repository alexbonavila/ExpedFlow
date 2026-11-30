<script setup lang="ts">
import { ref, useId, useTemplateRef } from 'vue'

defineProps<{
    appName: string
    skipLabel: string
    navigationLabel: string
    toggleLabel: string
    showNavigation: boolean
}>()

const navigationOpen = ref(false)
const navigationId = useId()
const mainId = useId()
const main = useTemplateRef('main')
const toggle = useTemplateRef('toggle')

function focusMain(): void {
    navigationOpen.value = false
    main.value?.focus()
}

function closeNavigation(): void {
    if (!navigationOpen.value) return
    navigationOpen.value = false
    toggle.value?.focus()
}

defineExpose({ focusMain })
</script>

<template>
    <div
        class="app-wrapper expedflow-shell"
        :class="{ 'expedflow-shell--public': !showNavigation }"
    >
        <a
            class="expedflow-skip-link"
            :href="`#${mainId}`"
            @click.prevent="focusMain"
            >{{ skipLabel }}</a
        >
        <header class="app-header expedflow-header">
            <button
                v-if="showNavigation"
                ref="toggle"
                type="button"
                class="btn expedflow-nav-toggle"
                :aria-expanded="navigationOpen"
                :aria-controls="navigationId"
                @click="navigationOpen = !navigationOpen"
                @keydown.esc.prevent="closeNavigation"
            >
                {{ toggleLabel }}
            </button>
            <span class="expedflow-brand">{{ appName }}</span>
            <div class="expedflow-controls"><slot name="controls" /></div>
        </header>
        <aside
            v-if="showNavigation"
            class="app-sidebar expedflow-sidebar"
            :data-open="navigationOpen"
            @keydown.esc.prevent="closeNavigation"
        >
            <nav :id="navigationId" :aria-label="navigationLabel">
                <slot name="navigation" />
            </nav>
        </aside>
        <main
            :id="mainId"
            ref="main"
            class="app-main expedflow-main"
            tabindex="-1"
        >
            <slot />
        </main>
    </div>
</template>
