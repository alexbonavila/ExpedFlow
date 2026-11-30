<script setup lang="ts">
defineProps<{ id: string; items: readonly string[] }>()
</script>

<template>
    <ul v-if="items.length" :id="id" class="text-danger mt-1 mb-0">
        <li v-for="(item, index) in items" :key="index">{{ item }}</li>
    </ul>
</template>
