import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import { createApiClient } from '../resources/js/spa/api'
import { messages } from '../resources/js/spa/messages'
import {
    auditFilters,
    defaultAuditDates,
} from '../resources/js/spa/administration/audit-filters'
import type { AuditEntry } from '../resources/js/spa/administration/audit-contract'
import AuditEntryPanel from '../resources/js/spa/administration/AuditEntryPanel.vue'

const fields = {
    ...defaultAuditDates(new Date('2026-03-01T00:30:00Z')),
    event: '',
    category: '',
    actor_id: '',
    subject_kind: '',
    subject_id: '',
    case_code: '',
} as const

it('uses UTC defaults, real calendar dates and a 31-day inclusive maximum', () => {
    expect(fields).toMatchObject({ from: '2026-02-23', to: '2026-03-01' })
    expect(auditFilters({ ...fields, from: '2026-02-30' }).errors).toEqual({
        from: 'auditInvalidDate',
    })
    expect(
        auditFilters({ ...fields, from: '2026-02-01', to: '2026-03-03' }).query,
    ).toBeDefined()
    expect(
        auditFilters({ ...fields, from: '2026-02-01', to: '2026-03-04' })
            .errors,
    ).toEqual({ to: 'auditInvalidRange' })
})

it('requires paired subject filters and canonical identifiers and retains leading zeroes in case codes', () => {
    expect(
        auditFilters({ ...fields, subject_kind: 'case', actor_id: '001' })
            .errors,
    ).toEqual({
        actor_id: 'positiveId',
        subject_id: 'auditSubjectPair',
    })
    expect(
        auditFilters({
            ...fields,
            subject_kind: 'case',
            subject_id: '18',
            case_code: '000000001',
        }).query,
    ).toMatchObject({
        case_code: '000000001',
        subject_kind: 'case',
        subject_id: 18,
    })
})

const entry: AuditEntry = {
    id: 12,
    event: 'user.updated',
    category: 'security',
    created_at: '2026-03-01T00:00:00.000Z',
    actor: { kind: 'user', id: 3, origin: 'authenticated' },
    subject: { kind: 'user', id: 8 },
    case_id: null,
    case_code: null,
    operation_id: '59408f36-baf7-4347-963a-b010de32065d',
    changes: {
        name: { before: null, after: '<img src=x>' },
        password: { changed: true },
    },
    metadata: {},
}

it('validates audit details and shows authored values only as text', async () => {
    const api = createApiClient(
        () => 'en',
        async () => Response.json({ data: entry }),
    )
    await expect(api.auditEntry(12)).resolves.toEqual(entry)
    await expect(api.auditEntry(13)).rejects.toMatchObject({
        kind: 'malformed',
    })
    const wrapper = mount(AuditEntryPanel, {
        props: { entry, timestamp: 'Mar 1, 2026, 12:00:00 AM' },
        global: {
            plugins: [createI18n({ legacy: false, locale: 'en', messages })],
        },
    })
    expect(wrapper.text()).toContain('<img src=x>')
    expect(wrapper.text()).toContain('Changed')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).toContain('Account 3')
})
