<script setup lang="ts">
import { roleLabel } from './labels'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useApi } from '../api'
import { useSession } from '../session'
import ConfirmAction from './ConfirmAction.vue'
import RequestFeedback from './RequestFeedback.vue'
import { useFieldErrors } from './feedback'
import { useRead, useWrite } from './requests'

const props = defineProps<{ accountId: number; catalogRevision?: number }>()
const { t } = useI18n()
const api = useApi()
const session = useSession()
const canAssign = computed(() => session.can('roles.assign'))
const canReadOptions = computed(
    () => session.can('roles.manage') && canAssign.value,
)
const scope = () => [props.accountId, canAssign.value, props.catalogRevision]
const grants = useRead(
    scope,
    (signal) => api.userAuthorization(props.accountId, signal),
    () => canAssign.value,
)
const roles = useRead(
    () => [canReadOptions.value, props.catalogRevision],
    (signal) => api.roles(signal),
    () => canReadOptions.value,
)
const write = useWrite(() => {
    grants.clear()
    roles.clear()
}, scope)
const { data, pending: loading, error: readError } = grants
const { data: options, pending: loadingOptions, error: roleError } = roles
const { pending, error, success, refreshRequired } = write
const field = useFieldErrors(() => error.value)
const selection = ref<number[]>([])
const confirming = ref(false)

watch(
    data,
    (next) => {
        selection.value = next?.roles.map((role) => role.id) ?? []
        confirming.value = false
    },
    { flush: 'sync' },
)
watch(
    canReadOptions,
    (canRead) => {
        if (!canRead) confirming.value = false
    },
    { flush: 'sync' },
)
const own = computed(
    () =>
        session.state.value.status === 'authenticated' &&
        props.accountId === session.state.value.identity.id,
)
const complete = computed(
    () =>
        data.value?.roles.every((role) =>
            options.value?.some(({ id }) => id === role.id),
        ) ?? false,
)

function refresh() {
    return Promise.all([grants.reload(), roles.reload()]).then(
        ([grantsReady, rolesReady]) => grantsReady && rolesReady,
    )
}

async function save() {
    if (
        !data.value ||
        !options.value ||
        !canReadOptions.value ||
        !complete.value
    )
        return
    const id = props.accountId
    const isOwn = own.value
    if (
        await write.run(
            () => api.replaceUserRoles(id, selection.value),
            (updated) => {
                data.value = updated
            },
        )
    ) {
        if (isOwn) await session.resolve(true)
    }
}
</script>

<template>
    <section v-if="canAssign" class="border rounded p-3 mt-3">
        <h3 class="h5">{{ t('membership') }}</h3>
        <RequestFeedback
            :pending="loading"
            :error="readError"
            :retry="grants.reload"
        />
        <RequestFeedback
            :pending="loadingOptions"
            :error="roleError"
            :retry="roles.reload"
        />
        <RequestFeedback
            :error="error"
            :success="success"
            :refresh-required="refreshRequired"
            :retry="refreshRequired ? () => write.refresh(refresh) : undefined"
        />
        <template v-if="data">
            <h4 class="h6">{{ t('assignedRoles') }}</h4>
            <ul v-if="data.roles.length">
                <li
                    v-for="role in data.roles"
                    :key="role.id"
                    class="text-break"
                >
                    {{ roleLabel(role.name, t) }}
                </li>
            </ul>
            <p v-else>{{ t('noRoles') }}</p>
            <h4 class="h6">{{ t('effectivePermissions') }}</h4>
            <ul
                v-if="data.permissions.length"
                class="d-flex flex-wrap column-gap-4"
            >
                <li v-for="permission in data.permissions" :key="permission">
                    <code>{{ permission }}</code>
                </li>
            </ul>
            <p v-else>{{ t('noPermissions') }}</p>
            <p v-if="!canReadOptions || roleError || (options && !complete)">
                {{ t('roleOptionsUnavailable') }}
            </p>
            <template v-else-if="options">
                <fieldset
                    :disabled="pending || refreshRequired || confirming"
                    class="mb-3"
                    :aria-describedby="
                        field('role_ids') ? 'membership-error' : undefined
                    "
                >
                    <legend class="h6">{{ t('saveMembership') }}</legend>
                    <p
                        v-if="field('role_ids')"
                        id="membership-error"
                        class="invalid-feedback d-block"
                    >
                        {{ field('role_ids') }}
                    </p>
                    <div
                        v-for="role in options"
                        :key="role.id"
                        class="form-check"
                    >
                        <label class="form-check-label text-break">
                            <input
                                v-model="selection"
                                :value="role.id"
                                type="checkbox"
                                class="form-check-input"
                                :disabled="own && role.name === 'admin'"
                            />
                            {{ roleLabel(role.name, t) }}
                        </label>
                    </div>
                </fieldset>
                <ConfirmAction
                    v-if="confirming"
                    :prompt="t('confirmMembership')"
                    :pending="pending"
                    :disabled="refreshRequired"
                    @confirm="save"
                    @cancel="confirming = false"
                />
                <button
                    v-else
                    type="button"
                    class="btn btn-primary"
                    :disabled="pending || refreshRequired"
                    @click="confirming = true"
                >
                    {{ t('saveMembership') }}
                </button>
            </template>
        </template>
    </section>
</template>
