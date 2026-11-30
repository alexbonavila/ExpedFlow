<script setup lang="ts">
import { roleLabel } from './labels'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useApi } from '../api'
import FormField from '../FormField.vue'
import { useSession } from '../session'
import ConfirmAction from './ConfirmAction.vue'
import PageControls from './PageControls.vue'
import PermissionEditor from './PermissionEditor.vue'
import RequestFeedback from './RequestFeedback.vue'
import RoleMembership from './RoleMembership.vue'
import { useFieldErrors } from './feedback'
import { usePagination } from './pagination'
import { useRead, useWrite } from './requests'
import { isIdentifier } from './transport'

const { t, locale } = useI18n()
const api = useApi()
const session = useSession()
const canManage = computed(() => session.can('roles.manage'))
const selected = ref<number>()
const editing = ref(false)
const roleName = ref('')
const permissions = ref<string[]>([])
const confirmation = ref<'create' | 'permissions' | 'delete'>()
const attempted = ref(false)
const heading = useTemplateRef('heading')
const search = ref('')
const memberInput = ref('')
const memberId = ref<number>()
const catalogRevision = ref(0)
const invalidId = ref(false)
const list = useRead(
    canManage,
    (signal) => api.roles(signal),
    () => canManage.value,
)
const catalog = useRead(
    () => [locale.value, canManage.value],
    (signal) => api.permissions(signal),
    () => canManage.value,
)
const record = useRead(
    () => [selected.value, canManage.value],
    (signal) =>
        selected.value === undefined
            ? Promise.reject(new Error('Missing role'))
            : api.role(selected.value, signal),
    () => selected.value !== undefined && canManage.value,
)
const write = useWrite(() => {
    list.clear()
    record.clear()
    catalog.clear()
    close()
}, canManage)
const { data: roles, pending: loadingList, error: listError } = list
const { data: options, pending: loadingCatalog, error: catalogError } = catalog
const { data: role, pending: loadingRole, error: roleError } = record
const { pending, error, success, refreshRequired } = write
const field = useFieldErrors(() => error.value)
const filtered = computed(() =>
    roles.value
        ?.filter((entry) =>
            entry.name
                .toLocaleLowerCase(locale.value)
                .includes(search.value.trim().toLocaleLowerCase(locale.value)),
        )
        .sort(
            (left, right) =>
                left.name.localeCompare(right.name, locale.value) ||
                left.id - right.id,
        ),
)
const { page, pages, visible } = usePagination(filtered)
const system = computed(
    () => role.value?.name === 'admin' || role.value?.name === 'user',
)
const admin = computed(() => role.value?.name === 'admin')
const reserved = computed(() =>
    ['admin', 'user'].includes(roleName.value.trim().toLowerCase()),
)
const nameError = computed(() =>
    attempted.value && !roleName.value.trim()
        ? t('required')
        : attempted.value && reserved.value
          ? t('systemRole')
          : field('name'),
)
watch(role, (entry) => {
    if (entry) {
        roleName.value = entry.name
        permissions.value = [...entry.permissions]
    }
})
watch(canManage, (allowed) => {
    if (!allowed) close()
})
watch(
    [editing, selected],
    () => {
        if (editing.value) heading.value?.focus()
    },
    { flush: 'post' },
)

function select(id?: number) {
    if (pending.value || refreshRequired.value) return
    selected.value = id
    editing.value = true
    attempted.value = false
    confirmation.value = undefined
    error.value = undefined
    success.value = false
    if (id === undefined) {
        roleName.value = ''
        permissions.value = []
    }
}
function close() {
    editing.value = false
    selected.value = undefined
    confirmation.value = undefined
}
function checkName() {
    attempted.value = true
    return !!roleName.value.trim() && !reserved.value
}
function lookup() {
    const raw = memberInput.value.trim()
    const id = Number(raw)
    invalidId.value = !/^[1-9][0-9]*$/.test(raw) || !isIdentifier(id)
    memberId.value = invalidId.value ? undefined : id
}
async function refresh() {
    const [listReady, catalogReady, roleReady] = await Promise.all([
        list.reload(),
        catalog.reload(),
        selected.value === undefined ? true : record.reload(),
    ])
    return listReady && catalogReady && roleReady
}
async function rename() {
    if (!role.value || system.value || !checkName()) return
    const id = role.value.id
    if (
        await write.run(
            () => api.renameRole(id, roleName.value.trim()),
            (result) => {
                role.value = result
            },
        )
    ) {
        catalogRevision.value++
        await list.reload()
    }
}
async function confirm() {
    if (!options.value || !canManage.value) return
    const keys = options.value
        .filter((permission) =>
            permission.restricted
                ? admin.value
                : permissions.value.includes(permission.key),
        )
        .map(({ key }) => key)
    let saved = false
    if (confirmation.value === 'create' && checkName()) {
        saved = await write.run(() =>
            api.createRole(roleName.value.trim(), keys),
        )
    } else if (role.value && confirmation.value === 'permissions') {
        const id = role.value.id
        saved = await write.run(
            () => api.replaceRolePermissions(id, keys),
            (updated) => {
                role.value = updated
            },
        )
        if (saved) await session.resolve(true)
    } else if (role.value && confirmation.value === 'delete' && !system.value) {
        const id = role.value.id
        saved = await write.run(() => api.deleteRole(id))
    }
    if (saved) {
        catalogRevision.value++
        confirmation.value = undefined
        if (
            !role.value ||
            !editing.value ||
            !roles.value?.some(({ id }) => id === selected.value)
        )
            close()
        await list.reload()
        if (
            selected.value !== undefined &&
            !roles.value?.some(({ id }) => id === selected.value)
        )
            close()
    }
}
</script>

<template>
    <div
        class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3"
    >
        <h1 class="h2">{{ t('roles') }}</h1>
        <button
            v-if="canManage"
            type="button"
            class="btn btn-primary"
            :disabled="pending || refreshRequired"
            @click="select()"
        >
            {{ t('createRole') }}
        </button>
    </div>
    <template v-if="canManage">
        <RequestFeedback
            :pending="loadingList"
            :error="listError"
            :retry="list.reload"
        />
        <RequestFeedback
            :error="error"
            :success="success"
            :refresh-required="refreshRequired"
            :retry="refreshRequired ? () => write.refresh(refresh) : undefined"
        />
        <section
            v-if="editing"
            class="card card-body mb-3"
            aria-labelledby="role-editor"
        >
            <h2 id="role-editor" ref="heading" class="h4" tabindex="-1">
                {{ t(selected === undefined ? 'createRole' : 'roleDetails') }}
            </h2>
            <RequestFeedback
                :pending="loadingRole"
                :error="roleError"
                :retry="record.reload"
            />
            <RequestFeedback
                :pending="loadingCatalog"
                :error="catalogError"
                :retry="catalog.reload"
            />
            <template v-if="selected === undefined || role">
                <form
                    v-if="!system"
                    novalidate
                    @submit.prevent="
                        role
                            ? rename()
                            : checkName() && (confirmation = 'create')
                    "
                >
                    <FormField
                        v-slot="{ attributes }"
                        :label="t('name')"
                        :error="nameError"
                    >
                        <input
                            v-bind="attributes"
                            v-model="roleName"
                            class="form-control"
                            maxlength="125"
                            required
                            :disabled="
                                pending || refreshRequired || !!confirmation
                            "
                        />
                    </FormField>
                    <button
                        type="submit"
                        class="btn btn-outline-primary mb-3"
                        :disabled="
                            pending ||
                            refreshRequired ||
                            !!confirmation ||
                            (!role && !options)
                        "
                    >
                        {{ t(role ? 'renameRole' : 'createRole') }}
                    </button>
                </form>
                <template v-else>
                    <h3 class="h5 text-break">
                        {{ roleLabel(role?.name ?? '', t) }}
                    </h3>
                    <p>{{ t('systemRole') }}</p>
                </template>
                <PermissionEditor
                    v-if="options"
                    v-model="permissions"
                    :permissions="options"
                    :administrator="admin"
                    :error="field('permissions')"
                    :disabled="pending || refreshRequired || !!confirmation"
                />
                <ConfirmAction
                    v-if="confirmation"
                    :prompt="
                        t(
                            confirmation === 'create'
                                ? 'confirmRoleCreate'
                                : confirmation === 'permissions'
                                  ? 'confirmPermissions'
                                  : 'confirmRoleDelete',
                            { name: role?.name ?? roleName },
                        )
                    "
                    :pending="pending"
                    :disabled="refreshRequired || !options"
                    @confirm="confirm"
                    @cancel="confirmation = undefined"
                />
                <div v-else class="d-flex flex-wrap gap-2">
                    <button
                        v-if="role"
                        type="button"
                        class="btn btn-primary"
                        :disabled="pending || refreshRequired || !options"
                        @click="confirmation = 'permissions'"
                    >
                        {{ t('rolePermissions') }}
                    </button>
                    <button
                        v-if="role && !system"
                        type="button"
                        class="btn btn-outline-danger"
                        :disabled="pending || refreshRequired || !options"
                        @click="confirmation = 'delete'"
                    >
                        {{ t('deleteRole') }}
                    </button>
                    <button
                        type="button"
                        class="btn btn-outline-secondary"
                        :disabled="pending"
                        @click="close"
                    >
                        {{ t('cancel') }}
                    </button>
                </div>
            </template>
        </section>
        <section v-if="roles" class="card card-body mb-3">
            <FormField v-slot="{ attributes }" :label="t('search')">
                <input
                    v-bind="attributes"
                    v-model="search"
                    type="search"
                    class="form-control"
                    maxlength="125"
                />
            </FormField>
            <p v-if="!visible.length" class="mb-0">{{ t('noRecords') }}</p>
            <ul v-else class="list-group">
                <li
                    v-for="entry in visible"
                    :key="entry.id"
                    class="list-group-item"
                >
                    <button
                        type="button"
                        class="btn btn-link text-start text-break p-0"
                        :aria-label="
                            t('manageRole', { name: roleLabel(entry.name, t) })
                        "
                        :disabled="pending || refreshRequired"
                        @click="select(entry.id)"
                    >
                        {{ roleLabel(entry.name, t) }}
                    </button>
                </li>
            </ul>
            <PageControls v-model="page" :pages="pages" />
        </section>
    </template>
    <section
        v-if="session.can('roles.assign')"
        class="card card-body"
        aria-labelledby="membership-lookup"
    >
        <h2 id="membership-lookup" class="h4">{{ t('membership') }}</h2>
        <form novalidate @submit.prevent="lookup">
            <FormField
                v-slot="{ attributes }"
                :label="t('accountId')"
                :error="invalidId ? t('positiveId') : undefined"
            >
                <input
                    v-bind="attributes"
                    v-model="memberInput"
                    class="form-control"
                    inputmode="numeric"
                    maxlength="16"
                    required
                />
            </FormField>
            <button type="submit" class="btn btn-outline-primary">
                {{ t('lookUpMembership') }}
            </button>
        </form>
        <RoleMembership
            v-if="memberId"
            :key="memberId"
            :account-id="memberId"
            :catalog-revision="catalogRevision"
        />
    </section>
</template>
