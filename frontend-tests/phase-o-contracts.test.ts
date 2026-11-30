import { describe, expect, it } from 'vitest'
import { createApiClient } from '../resources/js/spa/api'
import { civilDate, clockTime, task } from '../resources/js/spa/tasks/contracts'

const example = {
    id: 1,
    expedient_id: 2,
    status_id: 3,
    status: { id: 3, name: 'Waiting', position: 0 },
    name: 'Review',
    description: null,
    scheduled_date: '2028-02-29',
    scheduled_time: '00:00:00',
    position: 4,
    assignees: [],
    created_at: null,
    updated_at: null,
}

describe('Phase O response contracts', () => {
    it('keeps civil dates and midnight and rejects invalid dates and times', () => {
        expect(task(example)).toEqual(example)
        expect(civilDate('2026-02-29')).toBe(false)
        expect(civilDate('0999-12-31')).toBe(false)
        expect(clockTime('23:59:59')).toBe(true)
        expect(clockTime('24:00:00')).toBe(false)
        expect(task({ ...example, scheduled_date: null })).toBeUndefined()
        expect(task({ ...example, status_id: 4 })).toBeUndefined()
    })
    it('rejects task reads for the wrong parent', async () => {
        const api = createApiClient(
            () => 'en',
            async () => Response.json({ data: [example] }),
        )
        await expect(api.tasks.list(3)).rejects.toMatchObject({
            kind: 'malformed',
        })
    })
    it('rejects duplicate case membership across columns', async () => {
        const card = { id: 1, name: 'Case', code: '202600100', hidden: false }
        const api = createApiClient(
            () => 'en',
            async () =>
                Response.json({
                    data: [
                        {
                            id: 1,
                            name: 'First',
                            position: 0,
                            expedients: [card],
                        },
                        {
                            id: 2,
                            name: 'Second',
                            position: 1,
                            expedients: [card],
                        },
                    ],
                }),
        )
        await expect(api.caseBoard.list()).rejects.toMatchObject({
            kind: 'malformed',
        })
    })
})
