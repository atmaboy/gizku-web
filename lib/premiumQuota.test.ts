import { describe, expect, it } from 'vitest'
import { applyPremiumFloor } from '@/lib/premiumQuota'

const now = new Date('2026-12-05T00:00:00Z').getTime()
const future = new Date('2027-01-01T00:00:00Z')
const past = new Date('2026-11-01T00:00:00Z')

describe('applyPremiumFloor', () => {
  it('gratis 3, Premium 10', () => {
    expect(applyPremiumFloor(3, null, 10, now)).toBe(3)
    expect(applyPremiumFloor(3, future, 10, now)).toBe(10)
  })
  it('Premium yang sudah berakhir kembali ke lantai biasa', () => {
    expect(applyPremiumFloor(3, past, 10, now)).toBe(3)
  })
  it('limit khusus 15 tetap 15 (tidak diturunkan)', () => {
    expect(applyPremiumFloor(15, future, 10, now)).toBe(15)
  })
  it('menerima string ISO', () => {
    expect(applyPremiumFloor(3, '2027-01-01T00:00:00.000Z', 10, now)).toBe(10)
  })
})
