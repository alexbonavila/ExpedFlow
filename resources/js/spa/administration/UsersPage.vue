<script setup lang="ts">
import RecordTable from '../RecordTable.vue'
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useApi } from '../api'
import FormField from '../FormField.vue'
import { useSession } from '../session'
import { sessionScope } from '../cases/scope'
import SortHeader from '../tables/SortHeader.vue'
import TableControls from '../tables/TableControls.vue'
import TableCsvButton from '../tables/TableCsvButton.vue'
import { useRecordTable, type RecordColumn } from '../tables/use-record-table'
import ConfirmAction from './ConfirmAction.vue'
import PageControls from './PageControls.vue'
import PasswordEditor from './PasswordEditor.vue'
import RequestFeedback from './RequestFeedback.vue'
import RoleMembership from './RoleMembership.vue'
import UserEditor from './UserEditor.vue'
import { useRead, useWrite, watchForbidden } from './requests'
import type {
    UserCreate,
    UserProfile,
    UserQuery,
    UserRecord,
} from './transport'

const { t, locale } = useI18n()
const api = useApi()
const session = useSession()
const query = shallowRef<UserQuery>({})
const nameFilter = ref('')
const activeFilter = ref<'' | '1' | '0'>('')
const serverSort = ref<NonNullable<UserQuery['sort']>>('id')
const direction = ref<NonNullable<UserQuery['direction']>>('asc')
const selected = ref<number>()
const mode = ref<'create' | 'profile' | 'password' | 'active'>()
const editorTitle = computed(() =>
    t(
        mode.value === 'create'
            ? 'createUser'
            : mode.value === 'password'
              ? 'replacePassword'
              : 'editUser',
    ),
)
const heading = useTemplateRef('editorHeading')
const scope = computed(() =>
    session.can('users.manage') ? sessionScope(session.state.value) : undefined,
)
watch(
    scope,
    () => {
        close()
        nameFilter.value = ''
        activeFilter.value = ''
        serverSort.value = 'id'
        direction.value = 'asc'
        query.value = {}
    },
    { flush: 'sync' },
)
const filters = computed(() => [scope.value, locale.value, query.value])
const users = useRead(
    filters,
    (signal) => api.users(query.value, signal),
    () => !!scope.value,
)
const account = useRead(
    () => [scope.value, selected.value],
    (signal) =>
        selected.value === undefined
            ? Promise.reject(new Error('Missing selection'))
            : api.user(selected.value, signal),
    () => !!scope.value && selected.value !== undefined,
)
const write = useWrite(
    () => {
        users.clear()
        close()
    },
    scope,
    { enabled: () => !!scope.value },
)
const { data: rows, pending: loading, error: listError } = users
const { data: user, pending: loadingUser, error: userError } = account
const { pending, error, success, refreshRequired } = write
const columns: readonly RecordColumn<UserRecord>[] = [
    { id: 'name', value: (row) => row.name },
    { id: 'email', value: (row) => row.email },
    { id: 'language', value: (row) => row.locale.toUpperCase() },
    {
        id: 'accountState',
        value: (row) => t(row.active ? 'active' : 'inactive'),
    },
]
const csvColumns = computed(() =>
    columns.map((column) => ({
        label: t(column.id),
        value: column.value,
    })),
)
const {
    page,
    pages,
    pageSize,
    search,
    sorting,
    sort,
    clearSort,
    visible,
    filtered,
} = useRecordTable({
    rows,
    scope,
    columns,
    locale,
    pageSize: 15,
})
const canExport = () =>
    !!scope.value &&
    !!rows.value &&
    !loading.value &&
    !listError.value &&
    !pending.value &&
    !refreshRequired.value
const own = computed(
    () =>
        session.state.value.status === 'authenticated' &&
        user.value?.id === session.state.value.identity.id,
)
const cannotWrite = computed(
    () => refreshRequired.value || !session.can('users.manage'),
)
watch(
    [selected, mode],
    () => {
        if (mode.value) heading.value?.focus()
    },
    { flush: 'post' },
)

watchForbidden(listError, close)
watchForbidden(userError, users.clear)

function applyFilters() {
    clearSort()
    query.value = {
        q: nameFilter.value.trim() || undefined,
        active: activeFilter.value || undefined,
        sort: serverSort.value,
        direction: direction.value,
    }
}

function show(modeName: NonNullable<typeof mode.value>, id?: number) {
    if (pending.value || refreshRequired.value) return
    error.value = undefined
    success.value = false
    mode.value = modeName
    if (id !== undefined || modeName === 'create') selected.value = id
}

function close() {
    mode.value = undefined
    selected.value = undefined
}

async function refresh() {
    const records = await users.reload()
    if (selected.value === undefined) return records
    const detail = await account.reload()
    return detail && records
}

async function create(input: UserCreate) {
    if (await write.run(() => api.createUser(input))) {
        close()
        await users.reload()
    }
}

async function update(input: Partial<UserProfile>) {
    const id = user.value?.id
    if (id === undefined) return
    const isOwn = own.value
    if (await write.run(() => api.updateUser(id, input))) {
        close()
        if (isOwn) await session.resolve(true)
        await users.reload()
    }
}

async function replace(password: string, confirmation: string) {
    const id = user.value?.id
    if (id === undefined) return
    const isOwn = own.value
    if (
        await write.run(() => api.replacePassword(id, password, confirmation))
    ) {
        close()
        if (isOwn) session.invalidate()
    }
}

async function toggle() {
    const target = user.value
    if (!target || (own.value && target.active)) return
    if (await write.run(() => api.setUserActive(target.id, !target.active))) {
        close()
        await users.reload()
    }
}
</script>

<template>
    <div class="expedflow-page-heading mb-3">
        <h1 class="h2">{{ t('users') }}</h1>
        <button
            type="button"
            class="btn btn-primary"
            :disabled="pending || cannotWrite"
            @click="show('create')"
        >
            {{ t('createUser') }}
        </button>
    </div>
    <form class="card card-body mb-3" @submit.prevent="applyFilters">
        <div class="row">
            <div class="col-md-6 col-xl-4">
                <FormField v-slot="{ attributes }" :label="t('search')">
                    <input
                        v-bind="attributes"
                        v-model="nameFilter"
                        type="search"
                        class="form-control"
                        maxlength="255"
                    />
                </FormField>
            </div>
            <div class="col-md-6 col-xl-3">
                <FormField v-slot="{ attributes }" :label="t('accountState')">
                    <select
                        v-bind="attributes"
                        v-model="activeFilter"
                        class="form-select"
                    >
                        <option value="">{{ t('allAccounts') }}</option>
                        <option value="1">{{ t('active') }}</option>
                        <option value="0">{{ t('inactive') }}</option>
                    </select>
                </FormField>
            </div>
            <div class="col-md-6 col-xl-2">
                <FormField
                    v-slot="{ attributes }"
                    :label="t('phasePTableServerSort')"
                >
                    <select
                        v-bind="attributes"
                        v-model="serverSort"
                        class="form-select"
                    >
                        <option value="id">{{ t('recordId') }}</option>
                        <option value="name">{{ t('name') }}</option>
                        <option value="email">{{ t('email') }}</option>
                    </select>
                </FormField>
            </div>
            <div class="col-md-6 col-xl-3">
                <FormField
                    v-slot="{ attributes }"
                    :label="t('phasePTableServerDirection')"
                >
                    <select
                        v-bind="attributes"
                        v-model="direction"
                        class="form-select"
                    >
                        <option value="asc">{{ t('ascending') }}</option>
                        <option value="desc">{{ t('descending') }}</option>
                    </select>
                </FormField>
            </div>
        </div>
        <button type="submit" class="btn btn-outline-primary align-self-start">
            {{ t('applyFilters') }}
        </button>
    </form>
    <RequestFeedback
        :pending="loading"
        :error="listError"
        :empty="!!rows && filtered.length === 0"
        :retry="users.reload"
    />
    <RequestFeedback
        :error="error"
        :success="success"
        :refresh-required="refreshRequired"
        :retry="refreshRequired ? () => write.refresh(refresh) : undefined"
    />
    <section v-if="mode" class="card card-body mb-3" :aria-label="editorTitle">
        <h2 ref="editorHeading" class="h4" tabindex="-1">{{ editorTitle }}</h2>
        <p v-if="user" class="text-break">{{ user.name }} · {{ user.email }}</p>
        <RequestFeedback
            :pending="loadingUser"
            :error="userError"
            :retry="account.reload"
        />
        <UserEditor
            v-if="mode === 'create' || (mode === 'profile' && user)"
            :key="user?.id ?? 'new'"
            :user="mode === 'profile' ? user : undefined"
            :busy="pending"
            :disabled="cannotWrite"
            :failure="error"
            @create="create"
            @update="update"
            @cancel="close"
        />
        <div v-if="mode === 'profile' && user" class="expedflow-actions mt-3">
            <button
                type="button"
                class="btn btn-outline-primary"
                :disabled="pending || cannotWrite"
                @click="show('password')"
            >
                {{ t('replacePassword') }}
            </button>
            <button
                type="button"
                class="btn btn-outline-danger"
                :disabled="pending || cannotWrite || (own && user.active)"
                @click="show('active')"
            >
                {{ t(user.active ? 'disableUser' : 'enableUser') }}
            </button>
        </div>
        <RoleMembership
            v-if="mode === 'profile' && user && session.can('roles.assign')"
            :key="user.id"
            :account-id="user.id"
        />
        <PasswordEditor
            v-if="mode === 'password' && user"
            :busy="pending"
            :disabled="cannotWrite"
            :failure="error"
            @save="replace"
            @cancel="show('profile')"
        />
        <ConfirmAction
            v-if="mode === 'active' && user"
            :prompt="
                t(user.active ? 'confirmDisable' : 'confirmEnable', {
                    name: user.name,
                })
            "
            :pending="pending"
            :disabled="cannotWrite"
            @confirm="toggle"
            @cancel="show('profile')"
        />
    </section>
    <div v-if="scope" class="card card-body">
        <TableControls
            v-model:search="search"
            v-model:page-size="pageSize"
            :default-size="15"
        />
        <TableCsvButton
            :rows="filtered"
            :columns="csvColumns"
            filename="expedflow-users.csv"
            :ready="canExport"
        />
        <RecordTable
            v-if="rows && !loading && !listError"
            :caption="t('users')"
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
                        :aria-label="t('manageUser', { name: entry.name })"
                        :disabled="pending || refreshRequired"
                        @click="show('profile', entry.id)"
                    >
                        {{ entry.name }}
                    </button>
                </th>
                <td class="text-break">{{ entry.email }}</td>
                <td>{{ entry.locale.toUpperCase() }}</td>
                <td>{{ t(entry.active ? 'active' : 'inactive') }}</td>
            </tr>
        </RecordTable>
        <PageControls v-model="page" :pages="pages" />
    </div>
</template>
