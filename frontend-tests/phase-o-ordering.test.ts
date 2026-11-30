import { describe, expect, it } from 'vitest'
import { insertionPosition } from '../resources/js/spa/boards/ordering'

const columns = [
    {
        id: 1,
        name: 'Source',
        cards: [
            { id: 1, name: 'Moving' },
            { id: 2, name: 'Peer' },
        ],
    },
    {
        id: 2,
        name: 'Destination',
        cards: [
            { id: 3, name: 'Hidden start', hidden: true },
            { id: 4, name: 'Visible' },
            { id: 5, name: 'Hidden end', hidden: true },
        ],
    },
    { id: 3, name: 'Empty', cards: [] },
]

describe('board insertion positions', () => {
    it.each([
        [2, 0, 2],
        [2, 1, 4],
        [3, 0, 1],
        [1, 1, 2],
    ])(
        'translates column %i gap %i to full position %i',
        (to, gap, expected) => {
            expect(
                insertionPosition(columns, { id: 1, from: 1, to, gap }),
            ).toBe(expected)
        },
    )
    it('ignores unchanged and stale moves', () => {
        expect(
            insertionPosition(columns, { id: 1, from: 1, to: 1, gap: 0 }),
        ).toBeUndefined()
        expect(
            insertionPosition(columns, { id: 1, from: 1, to: 2, gap: 2 }),
        ).toBeUndefined()
        expect(
            insertionPosition(columns, { id: 99, from: 1, to: 2, gap: 0 }),
        ).toBeUndefined()
    })
})
