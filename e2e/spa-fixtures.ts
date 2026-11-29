import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { test as base, expect, type Page } from '@playwright/test'

type FixtureAction = 'create' | 'expire' | 'delete' | 'reset-link'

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

export interface Account {
    name: string
    email: string
    password: string
    expire: () => void
    resetFragment: () => string
}

export const test = base.extend<{ createAccount: () => Account }>({
    createAccount: async ({ baseURL }, use) => {
        if (!baseURL?.startsWith('http://127.0.0.1:')) {
            throw new Error(
                'SPA fixtures require the isolated loopback server.',
            )
        }
        const identifiers: string[] = []
        try {
            await use(() => {
                const id = randomBytes(12).toString('hex')
                const password = randomBytes(24).toString('base64url')
                command('create', id, password)
                identifiers.push(id)

                return {
                    name: `Browser ${id.slice(0, 8)}`,
                    email: `phase-l-${id}@example.test`,
                    password,
                    expire: () => {
                        command('expire', id)
                    },
                    resetFragment: () => command('reset-link', id),
                }
            })
        } finally {
            for (const id of identifiers) command('delete', id)
        }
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
