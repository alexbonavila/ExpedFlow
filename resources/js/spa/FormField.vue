<script setup lang="ts">
import { computed, useId } from 'vue'

const props = defineProps<{ label: string; error?: string }>()
const id = useId()
const attributes = computed(() => ({
    id,
    'aria-invalid': props.error ? true : undefined,
    'aria-describedby': props.error ? `${id}-error` : undefined,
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
