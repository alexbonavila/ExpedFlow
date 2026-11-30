<script setup lang="ts">
import { computed, useId } from 'vue'

const props = defineProps<{ label: string; error?: string; inputId?: string }>()
const fallbackId = useId()
const id = computed(() => props.inputId ?? fallbackId)
const attributes = computed(() => ({
    id: id.value,
    'aria-invalid': props.error ? true : undefined,
    'aria-describedby': props.error ? `${id.value}-error` : undefined,
}))
</script>

<template>
    <div class="mb-3">
        <label :for="id" class="form-label">{{ label }}</label>
        <slot :attributes="attributes" />
        <p v-if="error" :id="`${id}-error`" class="invalid-feedback d-block">
            {{ error }}
        </p>
    </div>
</template>
