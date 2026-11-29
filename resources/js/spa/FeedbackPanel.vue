<script setup lang="ts">
defineProps<{ message: string; tone: 'error' | 'status' }>()
</script>

<template>
    <div
        class="alert"
        :class="tone === 'error' ? 'alert-danger' : 'alert-info'"
        :role="tone === 'error' ? 'alert' : 'status'"
    >
        {{ message }}
    </div>
</template>
