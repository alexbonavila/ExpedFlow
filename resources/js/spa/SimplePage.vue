<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { MessageKey } from './messages'

defineProps<{ title: MessageKey }>()
const { t } = useI18n()
</script>

<template>
    <h1 class="h2">{{ t(title) }}</h1>
</template>
