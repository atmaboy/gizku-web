import { describe, expect, it } from 'vitest'
import { likePattern, searchTerm } from './userSearch'

describe('cari user', () => {
  it('minimal 2 huruf, spasi dibuang', () => {
    expect(searchTerm(undefined)).toBe('')
    expect(searchTerm(' a ')).toBe('')
    expect(searchTerm('  ra ')).toBe('ra')
    expect(searchTerm('x'.repeat(300))).toHaveLength(100)
  })
  it('wildcard dari input dicari apa adanya', () => {
    expect(likePattern('ra')).toBe('%ra%')
    expect(likePattern('a_b')).toBe('%a\\_b%')
    expect(likePattern('100%')).toBe('%100\\%%')
    expect(likePattern('a\\b')).toBe('%a\\\\b%')
  })
})
