<script setup lang="ts">
import { permissionGroup } from './labels'
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PermissionRecord } from './transport'

const props = defineProps<{
    permissions: readonly PermissionRecord[]
    administrator: boolean
    disabled?: boolean
    error?: string
}>()
const selected = defineModel<string[]>({ required: true })
const { t } = useI18n()
const errorId = useId()
const groups = computed(() => {
    const result = new Map<string, PermissionRecord[]>()
    for (const permission of props.permissions) {
        const group = result.get(permission.group) ?? []
        group.push(permission)
        result.set(permission.group, group)
    }
    return result
})
</script>

<template>
    <fieldset :aria-describedby="error ? errorId : undefined">
        <legend class="h5">{{ t('rolePermissions') }}</legend>
        <p v-if="error" :id="errorId" class="invalid-feedback d-block">
            {{ error }}
        </p>
        <div
            class="expedflow-permissions"
            tabindex="0"
            role="region"
            :aria-label="t('rolePermissions')"
        >
            <fieldset
                v-for="[group, entries] in groups"
                :key="group"
                :disabled="disabled"
                class="border rounded p-3 mb-2"
            >
                <legend class="float-none w-auto px-2 fs-6">
                    {{ permissionGroup(group, t) }}
                </legend>
                <div
                    v-for="entry in entries"
                    :key="entry.key"
                    class="form-check mb-2"
                >
                    <label class="form-check-label">
                        <input
                            :checked="
                                entry.restricted
                                    ? administrator
                                    : selected.includes(entry.key)
                            "
                            type="checkbox"
                            class="form-check-input"
                            :disabled="entry.restricted"
                            @change="
                                selected = selected.includes(entry.key)
                                    ? selected.filter(
                                          (key) => key !== entry.key,
                                      )
                                    : [...selected, entry.key]
                            "
                        />
                        {{ entry.label }}
                        <span
                            v-if="entry.restricted"
                            class="badge text-bg-secondary ms-1"
                            >{{ t('restricted') }}</span
                        >
                        <span class="d-block small text-body-secondary">{{
                            entry.description
                        }}</span>
                        <code>{{ entry.key }}</code>
                    </label>
                </div>
            </fieldset>
        </div>
    </fieldset>
</template>

<style scoped>
.expedflow-permissions {
    max-height: min(50vh, 28rem);
    overflow: auto;
}
</style>
