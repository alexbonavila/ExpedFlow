<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import { isLocale, localeNames, locales, type Locale } from './locale'

const props = defineProps<{
    label: string
    locale: Locale
    disabled: boolean
}>()
const emit = defineEmits<{ change: [locale: Locale] }>()
const id = useId()
const control = useTemplateRef('control')

function change(): void {
    const select = control.value
    if (!select) return
    const chosen = select.value
    select.value = props.locale
    if (isLocale(chosen) && chosen !== props.locale) emit('change', chosen)
}
</script>

<template>
    <label :for="id" class="visually-hidden">{{ label }}</label>
    <select
        :id="id"
        ref="control"
        class="form-control expedflow-language"
        :value="locale"
        :disabled="disabled"
        @change="change"
    >
        <option
            v-for="entry in locales"
            :key="entry"
            :value="entry"
            :lang="entry"
        >
            {{ localeNames[entry] }}
        </option>
    </select>
</template>
