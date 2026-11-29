<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
    <section class="expedflow-auth card">
        <div class="card-body">
            <h1 class="h2 mb-4">{{ title }}</h1>
            <slot />
        </div>
    </section>
</template>
