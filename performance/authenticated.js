import { check, sleep } from 'k6'
import execution from 'k6/execution'
import http from 'k6/http'
import { Trend } from 'k6/metrics'

const fixture = JSON.parse(open('/run/expedflow-fixture.json'))
const base = __ENV.TEST_BASE_URL
const endpoint = '/api/v1'
const operations = ['cases', 'board', 'case_detail', 'tasks', 'calendar', 'clients', 'types', 'tags', 'users', 'roles']
const payload = Object.fromEntries(operations.map((name) => [name, new Trend(name + '_payload_bytes')]))
const queries = Object.fromEntries(operations.map((name) => [name, new Trend(name + '_queries')]))
let authenticated = false

export const options = {
  noCookiesReset: true,
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    ...Object.fromEntries([0, 1, 2].map((actor) => ['ordinary_' + actor, {
      executor: 'constant-vus', vus: 1, duration: '30s', exec: 'ordinary', env: { ACTOR_INDEX: String(actor) },
    }])),
    administrator: { executor: 'constant-vus', vus: 1, duration: '10s', startTime: '30s', exec: 'administrator' },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>=0.99'],
    ...Object.fromEntries(operations.map((name) => ['http_req_duration{operation:' + name + '}', ['p(95)<1000']])),
  },
}

const params = {
  headers: { Accept: 'application/json', Referer: base + '/app', Origin: base },
  redirects: 0,
  timeout: '3s',
}

function signIn(index) {
  if (authenticated) return
  const account = fixture.accounts[index]
  http.get(base + '/sanctum/csrf-cookie', params)
  const csrf = http.cookieJar().cookiesForURL(base)['XSRF-TOKEN']?.[0]
  if (!check(csrf, { 'CSRF cookie exists': (value) => !!value })) throw new Error('Missing workload CSRF cookie')
  const result = http.post(base + endpoint + '/auth/login',
    JSON.stringify({ email: account.email, password: account.password }), {
      ...params, headers: { ...params.headers, 'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(csrf) },
    })
  const identity = result.status === 200 && result.json('data')
  if (!check(identity, { 'authenticated exact actor': (entry) => entry?.id === account.id }))
    throw new Error('Authenticated workload identity failed')
  authenticated = true
}

function read(operation, route, correct) {
  const response = http.get(base + endpoint + route, { ...params, tags: { operation } })
  // Count UTF-8 bytes for localized responses, including unescaped Unicode.
  payload[operation].add(encodeURIComponent(response.body ?? '').replace(/%[0-9A-F]{2}/g, '.').length)
  const count = Number(response.headers['X-Expedflow-Test-Query-Count'])
  const measured = Number.isSafeInteger(count) && count > 0
  if (measured) queries[operation].add(count)
  let valid = false
  try {
    if (response.status === 200 && measured) valid = correct(response.json('data'))
  } catch {
    // Invalid response fails the operation check below.
  }
  const matches = check(valid, { [operation + ' returns authorized fixture records']: (result) => result })
  if (response.status === 200 && !matches) execution.test.fail(operation + ' returned unexpected fixture records or measurements')
}

const query = encodeURIComponent(fixture.scope)
const expected = (count) => (rows) => Array.isArray(rows) && rows.length === count

function fixtureIndex(name, kind, count) {
  const prefix = fixture.scope + '-' + kind + '-'
  if (typeof name !== 'string' || !name.startsWith(prefix)) return null
  const suffix = name.slice(prefix.length)
  const index = Number(suffix)
  return String(index) === suffix && Number.isInteger(index) && index >= 0 && index < count ? index : null
}

function matchesBoard(columns, actor) {
  if (!Array.isArray(columns)) return false
  const entries = columns.flatMap((column) => column.expedients)
    .map((entry) => ({ index: fixtureIndex(entry.name, 'case', 240), hidden: entry.hidden }))
    .filter((entry) => entry.index !== null)
  return entries.length === 240 && new Set(entries.map(({ index }) => index)).size === 240 &&
    entries.every(({ index, hidden }) => hidden === (actor === 0 && index % 12 === 0))
}

function matchesCalendar(rows, actor) {
  return expected(fixture.owned[actor])(rows) &&
    new Set(rows.map(({ id }) => id)).size === rows.length &&
    rows.every((task) => {
      const index = fixtureIndex(task.name, 'task', 1200)
      return index !== null && (index % 10 === 0 || index % 3 === actor) && task.scheduled_date === '2028-02-29'
    })
}

export function ordinary() {
  const actor = Number(__ENV.ACTOR_INDEX)
  signIn(actor)
  read('cases', '/expedients?q=' + query + '&include=tags', (rows) =>
    expected(240)(rows) && rows.every((row) => row.name.startsWith(fixture.scope) && row.tags?.length === 1))
  read('board', '/expedients/board', (columns) => matchesBoard(columns, actor))
  read('case_detail', '/expedients/' + fixture.firstId, (entry) => entry.id === fixture.firstId)
  read('tasks', '/expedients/' + fixture.firstId + '/tasks', (rows) =>
    expected(5)(rows) && rows.every((task) => task.expedient_id === fixture.firstId))
  read('calendar', '/calendar/tasks?from=2028-02-29&to=2028-02-29', (rows) => matchesCalendar(rows, actor))
  read('clients', '/clients?q=' + query, expected(60))
  read('types', '/expedient-types?q=' + query, expected(12))
  read('tags', '/tags?q=' + query, expected(12))
  sleep(0.25)
}

export function administrator() {
  signIn(3)
  read('users', '/users?q=' + query, expected(4))
  read('roles', '/roles', (rows) => Array.isArray(rows) && rows.some((role) => role.name === 'admin'))
  sleep(0.25)
}
