import { expect, submitLogin, test } from './spa-fixtures'

test.use({ trace: 'off', screenshot: 'off' })

test('recovers from an interrupted identity read with a fresh request', async ({
    page,
    createAccount,
}) => {
    await page.route(
        '**/api/v1/me',
        (route) => route.abort('connectionreset'),
        { times: 1 },
    )
    await page.goto('/app')
    await expect(page.getByRole('alert')).toHaveText(
        'Your session could not be verified. Try again.',
    )
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    const account = createAccount()
    await submitLogin(page, account)
    await expect(page.getByText(`Signed in as ${account.name}`)).toBeVisible()
})

test('rejects a real stateful write missing CSRF and succeeds on an explicit retry', async ({
    page,
    createAccount,
}) => {
    await page.goto('/login')
    const account = createAccount()
    await submitLogin(page, account)
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()

    await page.route(
        '**/api/v1/auth/logout',
        async (route) => {
            // The HTTP client omits Fetch Metadata so Laravel checks the token.
            const rejected = await page.request.post('/api/v1/auth/logout', {
                headers: { Accept: 'application/json', Referer: page.url() },
            })
            await route.fulfill({ response: rejected })
        },
        { times: 1 },
    )
    const rejected = page.waitForResponse((response) =>
        response.url().endsWith('/api/v1/auth/logout'),
    )
    await page.getByRole('button', { name: 'Sign out' }).click()
    const response = await rejected
    expect(response.status()).toBe(419)
    expect(await response.json()).toMatchObject({ code: 'csrf_mismatch' })
    await expect(page.getByRole('alert')).toHaveText(
        'The security check expired. Try again.',
    )
    await expect(page.getByText(`Signed in as ${account.name}`)).toBeVisible()

    const refresh = page.waitForResponse((response) =>
        response.url().endsWith('/sanctum/csrf-cookie'),
    )
    await page.getByRole('button', { name: 'Sign out' }).click()
    expect((await refresh).status()).toBe(204)
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('receives the real login rate limit and shows retry timing', async ({
    page,
    createAccount,
}) => {
    await page.goto('/login')
    const account = createAccount()
    for (let attempt = 0; attempt < 6; attempt++) {
        const login = page.waitForResponse((response) =>
            response.url().endsWith('/api/v1/auth/login'),
        )
        await submitLogin(page, account, 'deliberately-invalid-password')
        const response = await login
        expect(response.status()).toBe(attempt < 5 ? 401 : 429)
        if (attempt === 5)
            expect(Number(response.headers()['retry-after'])).toBeGreaterThan(0)
        await expect(
            page.getByRole('button', { name: 'Sign in' }),
        ).toBeEnabled()
    }
    await expect(page.getByRole('alert')).toHaveText(
        /Too many attempts\. Try again in \d+ s\./,
    )
})

test('renders a 404 UI route and loads no external assets or browser credential storage', async ({
    page,
    baseURL,
    createAccount,
}) => {
    let externalRequest = false
    page.on('request', (request) => {
        externalRequest ||= new URL(request.url()).origin !== baseURL
    })
    const unknown = await page.goto('/app/unknown')
    expect(unknown?.status()).toBe(404)
    await expect(
        page.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible()

    await page.goto('/login')
    await page.getByRole('link', { name: 'Forgot your password?' }).click()
    await expect(
        page.getByRole('heading', { name: 'Recover your password' }),
    ).toBeVisible()
    await page.goBack()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await page.goForward()
    await expect(
        page.getByRole('heading', { name: 'Recover your password' }),
    ).toBeVisible()

    const account = createAccount()
    await page.goto('/login')
    await submitLogin(page, account)
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()

    expect(
        await page.evaluate(
            () =>
                Object.keys(localStorage).every(
                    (key) => key === 'expedflow.locale',
                ) && sessionStorage.length === 0,
        ),
    ).toBe(true)
    expect(
        (await page.context().cookies()).some(
            (cookie) => cookie.httpOnly && cookie.name.includes('session'),
        ),
    ).toBe(true)
    expect(externalRequest).toBe(false)
})
