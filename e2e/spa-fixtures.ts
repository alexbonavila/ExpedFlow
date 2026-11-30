import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { test as base, expect, type Page } from '@playwright/test'

type AccountKind =
    'admin' | 'ordinary' | 'reader' | 'case-creator' | 'kanban-reorder'
type FixtureAction =
    | 'create'
    | `create-${AccountKind}`
    | 'expire'
    | 'delete'
    | 'reset-link'
    | 'type'
    | 'type-blueprint'
    | 'type-checklist'
    | 'catalog-add'
    | 'catalog-clean'
    | 'revoke-reader'
    | 'phase-n-list'
    | 'phase-o-board'
    | 'calendar-grants'
    | 'calendar-tasks'

function command(action: FixtureAction, id: string, input?: string): string {
    try {
        return execFileSync(
            'php',
            ['tests/Support/spa-browser-fixture.php', action, id],
            {
                env: { ...process.env, APP_ENV: 'testing' },
                encoding: 'utf8',
                input,
                stdio: ['pipe', 'pipe', 'pipe'],
            },
        ).trim()
    } catch {
        throw new Error(`Guarded browser fixture failed (${action}).`)
    }
}

async function withStatusCatalog(
    id: string,
    work: () => Promise<void>,
): Promise<void> {
    const lock = spawn(
        'php',
        ['tests/Support/spa-browser-fixture.php', 'catalog-lock', id],
        {
            env: { ...process.env, APP_ENV: 'testing' },
            stdio: ['pipe', 'pipe', 'ignore'],
        },
    )
    const exit = once(lock, 'close')
    try {
        const ready = once(lock.stdout, 'data')
        const [message] = await Promise.race([ready, exit])
        if (!Buffer.isBuffer(message) || message.toString() !== 'ready') {
            throw new Error(
                'Could not acquire the isolated status catalog lock.',
            )
        }
        await work()
    } finally {
        lock.stdin.end()
        await exit
    }
}

export interface Account {
    id: number
    name: string
    email: string
    password: string
    scope: string
    createType: (kind?: 'blueprint' | 'checklist') => void
    createCaseList: () => void
    createBoardCases: () => void
    calendarGrants: (missing?: string) => void
    createCalendarTasks: (peer: Account) => void
    changeStatusCatalog: () => void
    clearStatusCatalog: () => void
    withStatusCatalog: (work: () => Promise<void>) => Promise<void>
    revokeReader: () => void
    expire: () => void
    resetFragment: () => string
}

export const test = base.extend<{
    createAccount: (kind?: AccountKind) => Account
}>({
    createAccount: async ({ baseURL }, use) => {
        if (!baseURL?.startsWith('http://127.0.0.1:')) {
            throw new Error(
                'SPA fixtures require the isolated loopback server.',
            )
        }
        const identifiers: string[] = []
        let cleanupFailed = false
        try {
            await use((kind) => {
                const id = randomBytes(12).toString('hex')
                const password = randomBytes(24).toString('base64url')
                const accountId = Number(
                    command(kind ? `create-${kind}` : 'create', id, password),
                )
                identifiers.push(id)
                if (!Number.isSafeInteger(accountId) || accountId <= 0)
                    throw new Error(
                        'The synthetic account identifier was invalid.',
                    )

                return {
                    id: accountId,
                    name: `Browser ${id.slice(0, 8)}`,
                    email: `phase-l-${id}@example.test`,
                    password,
                    scope: `phase-m-${id}`,
                    createType: (catalog) => {
                        command(catalog ? `type-${catalog}` : 'type', id)
                    },
                    createCaseList: () => {
                        command('phase-n-list', id)
                    },
                    createBoardCases: () => {
                        command('phase-o-board', id)
                    },
                    calendarGrants: (missing) =>
                        command('calendar-grants', id, missing ?? ''),
                    createCalendarTasks: (peer) =>
                        command('calendar-tasks', id, peer.scope),
                    changeStatusCatalog: () => {
                        command('catalog-add', id)
                    },
                    clearStatusCatalog: () => {
                        command('catalog-clean', id)
                    },
                    withStatusCatalog: (work) => withStatusCatalog(id, work),
                    revokeReader: () => {
                        command('revoke-reader', id)
                    },
                    expire: () => {
                        command('expire', id)
                    },
                    resetFragment: () => command('reset-link', id),
                }
            })
        } finally {
            for (const id of identifiers) {
                try {
                    command('delete', id)
                } catch {
                    cleanupFailed = true
                }
            }
        }
        if (cleanupFailed)
            throw new Error('Guarded browser fixture cleanup failed.')
    },
})

export { expect }

export async function submitLogin(
    page: Page,
    account: Account,
    password = account.password,
) {
    await page.getByLabel('Email address').fill(account.email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}
