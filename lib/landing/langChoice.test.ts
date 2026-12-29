import { describe, expect, it } from 'vitest'
import { shouldOfferEnglish } from '@/components/landing/v2/langChoice'

describe('tawaran bahasa Inggris', () => {
  it('tidak muncul di ketiga zona waktu Indonesia', () => {
    for (const z of ['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Ujung_Pandang', 'Asia/Jayapura']) {
      expect(shouldOfferEnglish(z, null), z).toBe(false)
    }
  })
  it('muncul di luar Indonesia, termasuk yang jamnya sama', () => {
    for (const z of ['Asia/Singapore', 'Asia/Bangkok', 'Asia/Tokyo', 'Europe/London']) {
      expect(shouldOfferEnglish(z, null), z).toBe(true)
    }
  })
  it('tidak muncul kalau sudah memilih atau zonanya tidak diketahui', () => {
    expect(shouldOfferEnglish('Europe/London', 'id')).toBe(false)
    for (const z of [undefined, '', 'UTC', 'Etc/GMT-7']) expect(shouldOfferEnglish(z, null)).toBe(false)
  })
})
