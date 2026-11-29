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
                class="btn btn-outline-secondary expedflow-nav-toggle"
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

<style scoped>
.expedflow-shell {
    display: grid;
    grid-template:
        'header header' auto 'sidebar main' 1fr / minmax(12rem, 15rem)
        minmax(0, 1fr);
    min-height: 100vh;
    background: #f2f5f8;
    color: #1c2939;
}

.expedflow-shell--public {
    grid-template: 'header' auto 'main' 1fr / minmax(0, 1fr);
}

.expedflow-header {
    grid-area: header;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.75rem 1rem;
    min-width: 0;
    padding: 0.875rem clamp(1rem, 3vw, 2rem);
    background: #fff;
    border-bottom: 1px solid #d9e1e8;
}

.expedflow-brand {
    font-size: 1.25rem;
    font-weight: 700;
    letter-spacing: -0.03em;
}

.expedflow-controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-inline-start: auto;
}

.expedflow-sidebar {
    position: static;
    grid-area: sidebar;
    width: auto;
    padding: 1.25rem 1rem;
    background: #183149;
    color: #fff;
}

.expedflow-main {
    grid-area: main;
    min-width: 0;
    padding: clamp(1rem, 5vw, 3rem);
}

.expedflow-nav-toggle {
    display: none;
}

.expedflow-skip-link {
    position: absolute;
    z-index: 10;
    inset: 0.5rem auto auto 0.5rem;
    padding: 0.5rem 0.75rem;
    background: #fff;
    color: #183149;
}

.expedflow-skip-link:not(:focus) {
    clip-path: inset(50%);
}

.expedflow-shell :deep(:focus-visible) {
    outline: 3px solid #2964a0;
    outline-offset: 3px;
}

.expedflow-sidebar :deep(:focus-visible) {
    outline-color: #fff;
}

@media (max-width: 47.99rem) {
    .expedflow-shell {
        grid-template: 'header' auto 'sidebar' auto 'main' 1fr / minmax(0, 1fr);
    }

    .expedflow-shell--public {
        grid-template: 'header' auto 'main' 1fr / minmax(0, 1fr);
    }

    .expedflow-nav-toggle {
        display: inline-block;
    }

    .expedflow-sidebar[data-open='false'] {
        display: none;
    }
}
</style>
