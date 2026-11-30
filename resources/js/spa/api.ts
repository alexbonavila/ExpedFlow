import { inject, type InjectionKey } from 'vue'
import {
    administration,
    type AdministrationPath,
} from './administration/transport'
import { createCasesApi, type CaseEndpoint } from './cases/requests'
import { createBoardApi, type BoardEndpoint } from './boards/requests'
import { createCalendarApi, type CalendarEndpoint } from './calendar/requests'
import { createTaskApi, type TaskEndpoint } from './tasks/requests'
import { isLocale, type Locale } from './locale'

export { isLocale, locales, type Locale } from './locale'

export interface Identity {
    id: number
    name: string
    email: string
    locale: Locale
    active: boolean
    permissions: string[]
}

export interface Credentials {
    email: string
    password: string
}

export interface PasswordReset extends Credentials {
    token: string
    password_confirmation: string
}

const httpErrorEntries = [
    [400, 'badRequest'],
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [404, 'notFound'],
    [405, 'methodNotAllowed'],
    [409, 'conflict'],
    [413, 'payloadTooLarge'],
    [419, 'csrf'],
    [422, 'validation'],
    [429, 'rateLimited'],
] as const

type HttpErrorKind = (typeof httpErrorEntries)[number][1]
const httpErrors = new Map<number, HttpErrorKind>(httpErrorEntries)

export type ApiErrorKind =
    HttpErrorKind | 'server' | 'http' | 'network' | 'aborted' | 'malformed'

export class ApiError extends Error {
    constructor(
        readonly kind: ApiErrorKind,
        readonly status?: number,
        readonly code?: string,
        readonly fieldErrors?: ReadonlyMap<string, readonly string[]>,
        readonly retryAfter?: number,
    ) {
        super(kind)
        this.name = 'ApiError'
    }
}

export function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isStringList(value: unknown): value is string[] {
    return (
        Array.isArray(value) && value.every((item) => typeof item === 'string')
    )
}

function identity(value: unknown): Identity | undefined {
    if (!isObject(value) || !isObject(value.data)) return

    const { id, name, email, locale, active, permissions } = value.data
    if (
        typeof id === 'number' &&
        Number.isInteger(id) &&
        typeof name === 'string' &&
        typeof email === 'string' &&
        isLocale(locale) &&
        typeof active === 'boolean' &&
        isStringList(permissions)
    ) {
        return { id, name, email, locale, active, permissions }
    }
}

export function action<Code extends string>(code: Code) {
    return (value: unknown): Code | undefined => {
        if (
            isObject(value) &&
            value.code === code &&
            typeof value.message === 'string'
        ) {
            return code
        }
    }
}

function readFieldErrors(
    value: unknown,
): ReadonlyMap<string, readonly string[]> | undefined {
    if (!isObject(value)) return

    const fields = new Map<string, readonly string[]>()
    for (const [key, messages] of Object.entries(value)) {
        if (!isStringList(messages)) return
        fields.set(key, messages)
    }
    return fields
}

function readRetryAfter(header: string | null): number | undefined {
    if (header === null) return
    if (/^\d+$/.test(header)) {
        const seconds = Number(header)
        return Number.isSafeInteger(seconds) ? seconds : undefined
    }

    if (!header.endsWith(' GMT')) return
    const timestamp = Date.parse(header)
    if (Number.isFinite(timestamp)) {
        return Math.max(0, Math.ceil((timestamp - Date.now()) / 1000))
    }
}

function readXsrfCookie(cookies: string): string | undefined {
    const entry = cookies
        .split(';')
        .map((cookie) => cookie.trim())
        .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
    if (entry === undefined) return

    try {
        const token = decodeURIComponent(entry.slice('XSRF-TOKEN='.length))
        if (/^[\x21-\x7e]+$/.test(token)) return token
    } catch {
        return
    }
}

function transportError(error: unknown, signal?: AbortSignal): ApiError {
    if (
        signal?.aborted ||
        (error instanceof DOMException && error.name === 'AbortError')
    ) {
        return new ApiError('aborted')
    }
    return new ApiError('network')
}

type Endpoint =
    | '/auth/login'
    | '/auth/logout'
    | '/auth/forgot-password'
    | '/auth/reset-password'
    | '/me'
    | '/me/locale'
    | AdministrationPath
    | CaseEndpoint
    | BoardEndpoint
    | TaskEndpoint
    | CalendarEndpoint

type RequestPath =
    | `/api/v1${Endpoint}`
    | `/api/v1${Endpoint}?${string}`
    | '/sanctum/csrf-cookie'

export interface RequestOptions {
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
    signal?: AbortSignal
    body?: object
    multipart?: FormData
    query?: URLSearchParams
    status?: 200 | 201
}

export function createApiClient(
    locale: () => Locale,
    fetchRequest: typeof fetch = (input, init) => fetch(input, init),
    cookies: () => string = () => document.cookie,
) {
    let refreshCsrf = false

    async function send(
        path: RequestPath,
        options: RequestOptions,
        token?: string,
    ): Promise<Response> {
        const { method, body, multipart, signal } = options
        const headers = new Headers({
            Accept: 'application/json',
            'Accept-Language': locale(),
        })
        if (!multipart && body !== undefined)
            headers.set('Content-Type', 'application/json')
        if (token !== undefined) headers.set('X-XSRF-TOKEN', token)

        try {
            return await fetchRequest(path, {
                method,
                headers,
                signal,
                body:
                    multipart ??
                    (body === undefined ? undefined : JSON.stringify(body)),
                mode: 'same-origin',
                credentials: 'same-origin',
                cache: 'no-store',
                redirect: 'error',
                referrer: '/',
                referrerPolicy: 'same-origin',
            })
        } catch (error) {
            throw transportError(error, signal)
        }
    }

    async function json(
        response: Response,
        signal?: AbortSignal,
    ): Promise<unknown> {
        if (
            response.headers
                .get('Content-Type')
                ?.split(';')[0]
                ?.trim()
                .toLowerCase() !== 'application/json'
        )
            return

        try {
            return await response.json()
        } catch (error) {
            if (!(error instanceof SyntaxError))
                throw transportError(error, signal)
        }
    }

    function httpError(response: Response, body: unknown): ApiError {
        const status = response.status
        const envelope =
            isObject(body) &&
            typeof body.message === 'string' &&
            typeof body.code === 'string'
                ? body
                : undefined
        const code =
            typeof envelope?.code === 'string' ? envelope.code : undefined
        const fields = readFieldErrors(envelope?.errors)

        return new ApiError(
            httpErrors.get(status) ?? (status >= 500 ? 'server' : 'http'),
            status,
            code,
            fields,
            readRetryAfter(response.headers.get('Retry-After')),
        )
    }

    async function xsrfToken(
        force: boolean,
        signal?: AbortSignal,
    ): Promise<string> {
        const existing = readXsrfCookie(cookies())
        if (existing !== undefined && !force && !refreshCsrf) return existing

        const response = await send('/sanctum/csrf-cookie', {
            method: 'GET',
            signal,
        })
        if (response.status === 419) refreshCsrf = true
        if (!response.ok)
            throw httpError(response, await json(response, signal))
        if (response.status !== 204)
            throw new ApiError('malformed', response.status)

        const token = readXsrfCookie(cookies())
        if (token === undefined) throw new ApiError('csrf')
        refreshCsrf = false
        return token
    }

    async function request<Result>(
        endpoint: Endpoint,
        options: RequestOptions & {
            decodeError?: (value: unknown, status: number) => Result | undefined
        },
        decode: (value: unknown) => Result | undefined,
    ): Promise<Result> {
        const { method, signal } = options
        const token =
            method === 'GET'
                ? undefined
                : await xsrfToken(endpoint === '/auth/login', signal)
        const path = options.query?.size
            ? (`/api/v1${endpoint}?${options.query}` as const)
            : (`/api/v1${endpoint}` as const)
        const response = await send(path, options, token)
        if (response.status === 419) refreshCsrf = true
        if (!response.ok) {
            const body = await json(response, signal)
            const alternative = options.decodeError?.(body, response.status)
            if (alternative !== undefined) return alternative
            throw httpError(response, body)
        }
        if (response.status !== (options.status ?? 200))
            throw new ApiError('malformed', response.status)

        const result = decode(await json(response, signal))
        if (result === undefined)
            throw new ApiError('malformed', response.status)
        return result
    }

    return {
        ...administration(request),
        cases: createCasesApi(request),
        caseBoard: createBoardApi(request),
        tasks: createTaskApi(request),
        calendar: createCalendarApi(request),
        me: (signal?: AbortSignal) =>
            request('/me', { method: 'GET', signal }, identity),
        login: (body: Credentials, signal?: AbortSignal) =>
            request('/auth/login', { method: 'POST', body, signal }, identity),
        logout: (signal?: AbortSignal) =>
            request(
                '/auth/logout',
                { method: 'POST', signal },
                action('logged_out'),
            ),
        updateLocale: (locale: Locale, signal?: AbortSignal) =>
            request(
                '/me/locale',
                { method: 'PATCH', body: { locale }, signal },
                identity,
            ),
        forgotPassword: (email: string, signal?: AbortSignal) =>
            request(
                '/auth/forgot-password',
                { method: 'POST', body: { email }, signal },
                action('recovery_requested'),
            ),
        resetPassword: (body: PasswordReset, signal?: AbortSignal) =>
            request(
                '/auth/reset-password',
                { method: 'POST', body, signal },
                action('password_reset'),
            ),
    }
}

export type ApiClient = ReturnType<typeof createApiClient>

export const apiKey: InjectionKey<ApiClient> = Symbol('API client')

export function useApi(): ApiClient {
    const api = inject(apiKey)
    if (!api) throw new Error('API client was not provided')
    return api
}
