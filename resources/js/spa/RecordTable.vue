<script setup lang="ts">
defineProps<{ caption: string }>()
</script>

<template>
    <div
        class="table-responsive expedflow-table-scroll"
        role="region"
        :aria-label="caption"
        tabindex="0"
    >
        <table class="table align-middle mb-0">
            <caption class="visually-hidden">
                {{
                    caption
                }}
            </caption>
            <thead>
                <tr>
                    <slot name="head" />
                </tr>
            </thead>
            <tbody>
                <slot />
            </tbody>
        </table>
    </div>
</template>
