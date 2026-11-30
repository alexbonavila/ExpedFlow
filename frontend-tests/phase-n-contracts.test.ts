import { describe, expect, it } from 'vitest'
import {
    access,
    hasEvery,
    isCaseCode,
    isTagColor,
    isTypeCode,
    parseId,
} from '../resources/js/spa/cases/contracts'

describe('Phase N primitives', () => {
    it('only accepts canonical safe positive route identifiers', () => {
        expect(parseId('9007199254740991')).toBe(Number.MAX_SAFE_INTEGER)
        for (const id of [
            '01',
            '0',
            '-1',
            '1e3',
            ' 1',
            '9007199254740992',
            ['1'],
            1,
        ]) {
            expect(parseId(id)).toBeUndefined()
        }
    })

    it('keeps leading code digits and permits only RGB swatch values', () => {
        expect(isTypeCode('00')).toBe(true)
        expect(isTypeCode(0)).toBe(false)
        expect(isCaseCode('202600100')).toBe(true)
        expect(isCaseCode('20261')).toBe(false)
        expect(isTagColor('#aB012F')).toBe(true)
        expect(isTagColor('url(https://example.test)')).toBe(false)
    })

    it('uses effective keys for operation requirements', () => {
        expect(hasEvery(['admin'], access.storage)).toBe(false)
        expect(hasEvery(['expedients.view'], access.storage)).toBe(false)
        expect(hasEvery([...access.storage], access.storage)).toBe(true)
    })
})
