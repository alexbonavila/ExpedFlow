<script setup lang="ts">
import FormField from './FormField.vue'

defineOptions({ inheritAttrs: false })
defineProps<{
    inputId?: string
    label: string
    error?: string
    type?: 'text' | 'email' | 'password' | 'search'
}>()
const value = defineModel<string>({ required: true })
</script>

<template>
    <FormField
        v-slot="{ attributes }"
        :label="label"
        :error="error"
        :input-id="inputId"
    >
        <input
            v-model="value"
            v-bind="{ ...$attrs, ...attributes }"
            class="form-control"
            :type="type ?? 'text'"
        />
    </FormField>
</template>
