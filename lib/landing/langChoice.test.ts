import { describe, expect, it } from 'vitest'
import { shouldOfferEnglish } from '@/components/landing/v2/langChoice'

describe('tawaran bahasa Inggris', () => {
  it('hanya untuk browser non-Indonesia yang belum memilih', () => {
    expect(shouldOfferEnglish('en-US', null)).toBe(true)
    expect(shouldOfferEnglish('ja', null)).toBe(true)
    expect(shouldOfferEnglish('id-ID', null)).toBe(false)
    expect(shouldOfferEnglish('in', null)).toBe(false)
    expect(shouldOfferEnglish(undefined, null)).toBe(false)
    expect(shouldOfferEnglish('en-US', 'id')).toBe(false)
    expect(shouldOfferEnglish('en-US', 'en')).toBe(false)
  })
})
