<script setup lang="ts">
import { roleLabel } from './labels'
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useApi } from '../api'
import TextField from '../TextField.vue'
import { useSession } from '../session'
import { sessionScope } from '../cases/scope'
import RecordTable from '../RecordTable.vue'
import SortHeader from '../tables/SortHeader.vue'
import TableControls from '../tables/TableControls.vue'
import TableCsvButton from '../tables/TableCsvButton.vue'
import { useRecordTable, type RecordColumn } from '../tables/use-record-table'
import ConfirmAction from './ConfirmAction.vue'
import PageControls from './PageControls.vue'
import PermissionEditor from './PermissionEditor.vue'
import RequestFeedback from './RequestFeedback.vue'
import RoleMembership from './RoleMembership.vue'
import { useFieldErrors } from './feedback'
import { useRead, useWrite } from './requests'
import { isIdentifier, type RoleRecord } from './transport'

const { t, locale } = useI18n()
const api = useApi()
const session = useSession()
const canManage = computed(() => session.can('roles.manage'))
const identityScope = computed(() => sessionScope(session.state.value))
const scope = computed(() =>
    canManage.value ? identityScope.value : undefined,
)
const selected = ref<number>()
const editing = ref(false)
const roleName = ref('')
const permissions = ref<string[]>([])
const confirmation = ref<'create' | 'permissions' | 'delete'>()
const attempted = ref(false)
const editorTitle = computed(() =>
    t(selected.value === undefined ? 'createRole' : 'roleDetails'),
)
const heading = useTemplateRef('heading')
const memberInput = ref('')
const memberId = ref<number>()
const catalogRevision = ref(0)
const invalidId = ref(false)
const list = useRead(
    scope,
    (signal) => api.roles(signal),
    () => !!scope.value,
)
const catalog = useRead(
    () => [locale.value, scope.value],
    (signal) => api.permissions(signal),
    () => !!scope.value,
)
const record = useRead(
    () => [selected.value, scope.value],
    (signal) =>
        selected.value === undefined
            ? Promise.reject(new Error('Missing role'))
            : api.role(selected.value, signal),
    () => selected.value !== undefined && !!scope.value,
)
const write = useWrite(() => {
    list.clear()
    record.clear()
    catalog.clear()
    close()
}, scope)
const { data: roles, pending: loadingList, error: listError } = list
const { data: options, pending: loadingCatalog, error: catalogError } = catalog
const { data: role, pending: loadingRole, error: roleError } = record
const { pending, error, success, refreshRequired } = write
const field = useFieldErrors(() => error.value)
const columns: readonly RecordColumn<RoleRecord>[] = [
    { id: 'name', value: (row) => roleLabel(row.name, t) },
    { id: 'recordId', value: (row) => row.id },
]
const csvColumns = computed(() => [
    { label: t('name'), value: columns[0]!.value },
])
const { page, pages, pageSize, search, sorting, sort, visible, filtered } =
    useRecordTable({
        rows: roles,
        scope,
        columns,
        locale,
        pageSize: 15,
        initialSort: 'name',
    })
const canExport = () =>
    !!scope.value &&
    !!roles.value &&
    !loadingList.value &&
    !listError.value &&
    !pending.value &&
    !refreshRequired.value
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
watch(
    scope,
    () => {
        close()
        roleName.value = ''
        permissions.value = []
    },
    { flush: 'sync' },
)
watch(
    identityScope,
    () => {
        memberId.value = undefined
        memberInput.value = ''
        invalidId.value = false
    },
    { flush: 'sync' },
)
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
    <div class="expedflow-page-heading mb-3">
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
            :aria-label="editorTitle"
        >
            <h2 ref="heading" class="h4" tabindex="-1">{{ editorTitle }}</h2>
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
                    <TextField
                        :label="t('name')"
                        :error="nameError"
                        v-model="roleName"
                        maxlength="125"
                        required
                        :disabled="pending || refreshRequired || !!confirmation"
                    />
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
                <div v-else class="expedflow-actions">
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
        <section class="card card-body mb-3">
            <TableControls
                v-model:search="search"
                v-model:page-size="pageSize"
                :default-size="15"
            />
            <TableCsvButton
                :rows="filtered"
                :columns="csvColumns"
                filename="expedflow-roles.csv"
                :ready="canExport"
            />
            <RequestFeedback :empty="!!roles && filtered.length === 0" />
            <RecordTable
                v-if="roles && !loadingList && !listError"
                :caption="t('roles')"
            >
                <template #head>
                    <SortHeader
                        v-for="column in columns"
                        :key="column.id"
                        :label="t(column.id)"
                        :descending="
                            sorting?.id === column.id ? sorting.desc : undefined
                        "
                        @sort="sort(column.id)"
                    />
                </template>
                <tr v-for="entry in visible" :key="entry.id">
                    <th scope="row">
                        <button
                            type="button"
                            class="btn btn-link text-start text-break p-0"
                            :aria-label="
                                t('manageRole', {
                                    name: roleLabel(entry.name, t),
                                })
                            "
                            :disabled="pending || refreshRequired"
                            @click="select(entry.id)"
                        >
                            {{ roleLabel(entry.name, t) }}
                        </button>
                    </th>
                    <td>{{ entry.id }}</td>
                </tr>
            </RecordTable>
            <PageControls v-model="page" :pages="pages" />
        </section>
    </template>
    <section
        v-if="session.can('roles.assign')"
        class="card card-body"
        :aria-label="t('membership')"
    >
        <h2 class="h4">{{ t('membership') }}</h2>
        <form novalidate @submit.prevent="lookup">
            <TextField
                :label="t('accountId')"
                :error="invalidId ? t('positiveId') : undefined"
                v-model="memberInput"
                inputmode="numeric"
                maxlength="16"
                required
            />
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
