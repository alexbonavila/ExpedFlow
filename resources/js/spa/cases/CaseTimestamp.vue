<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{ value: string | null }>()
const { t, locale } = useI18n()
const formatted = computed(() =>
    props.value
        ? new Intl.DateTimeFormat(locale.value, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
              timeZone: 'UTC',
              timeZoneName: 'short',
          }).format(new Date(props.value))
        : '',
)
</script>

<template>
    <time v-if="value" :datetime="value">{{ formatted }}</time>
    <span v-else>{{ t('phaseN.none') }}</span>
</template>
