<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import AppShell from './AppShell.vue'

const { t } = useI18n()
const route = useRoute()
const shell = useTemplateRef('shell')

watch(
    () => route.path,
    () => shell.value?.focusMain(),
    { flush: 'post' },
)
</script>

<template>
    <AppShell
        ref="shell"
        app-name="ExpedFlow"
        :skip-label="t('skipToMain')"
        :navigation-label="t('navigation')"
        :toggle-label="t('menu')"
        :show-navigation="route.meta.requiresSession === true"
    >
        <template #navigation>
            <RouterLink
                class="nav-link px-3 py-2 rounded expedflow-home-link"
                :to="{ name: 'home' }"
            >
                {{ t('home') }}
            </RouterLink>
        </template>
        <RouterView />
    </AppShell>
</template>

<style scoped>
.expedflow-home-link {
    color: #fff;
}

.expedflow-home-link:hover,
.expedflow-home-link.router-link-exact-active {
    background: #2c4c68;
}
</style>
