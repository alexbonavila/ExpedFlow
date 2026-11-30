<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import FormField from '../FormField.vue'
import TextField from '../TextField.vue'

const props = defineProps<{ defaultSize: number }>()
const search = defineModel<string>('search', { required: true })
const pageSize = defineModel<number>('pageSize', { required: true })
const sizes = computed(() =>
    [...new Set([10, props.defaultSize, 25, 50])].sort((a, b) => a - b),
)
const { t, n } = useI18n()
</script>

<template>
    <div class="row g-2 mb-3">
        <div class="col-sm-8">
            <TextField
                v-model="search"
                type="search"
                maxlength="255"
                :label="t('phasePTableSearch')"
            />
        </div>
        <div class="col-sm-4">
            <FormField
                v-slot="{ attributes }"
                :label="t('phasePTablePageSize')"
            >
                <select
                    v-bind="attributes"
                    v-model="pageSize"
                    class="form-select"
                >
                    <option v-for="size in sizes" :key="size" :value="size">
                        {{ n(size) }}
                    </option>
                </select>
            </FormField>
        </div>
    </div>
</template>
