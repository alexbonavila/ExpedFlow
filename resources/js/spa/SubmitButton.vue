<script setup lang="ts">
defineProps<{ label: string; pendingLabel: string; pending: boolean }>()
</script>

<template>
    <button
        type="submit"
        class="btn btn-primary"
        :disabled="pending"
        :aria-busy="pending || undefined"
    >
        {{ pending ? pendingLabel : label }}
    </button>
</template>
