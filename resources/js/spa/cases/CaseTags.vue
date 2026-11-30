<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { isTagColor, type CaseTag } from './contracts'

defineProps<{ tags: readonly CaseTag[] }>()
const { t } = useI18n()
</script>

<template>
    <ul v-if="tags.length" class="list-inline mb-0">
        <li v-for="tag in tags" :key="tag.id" class="list-inline-item">
            <span
                v-if="isTagColor(tag.color)"
                aria-hidden="true"
                class="d-inline-block rounded border me-1"
                :style="{
                    backgroundColor: tag.color,
                    width: '.75em',
                    height: '.75em',
                }"
            ></span
            >{{ tag.name }}
        </li>
    </ul>
    <span v-else>{{ t('phaseN.none') }}</span>
</template>
