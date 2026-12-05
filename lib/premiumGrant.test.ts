import { describe, expect, it } from 'vitest'
import { resolvePremiumUntil } from '@/lib/premiumGrant'

const now = new Date('2026-12-05T00:00:00.000Z')

describe('resolvePremiumUntil', () => {
  it('hanya durasi yang diizinkan (7/30/90/365 hari)', () => {
    expect(resolvePremiumUntil({ days: 90 }, now)).toEqual({ until: new Date('2027-03-05T00:00:00.000Z') })
    expect(resolvePremiumUntil({ days: 7 }, now)).toEqual({ until: new Date('2026-12-12T00:00:00.000Z') })
    expect(resolvePremiumUntil({ days: 10 }, now)).toEqual({ error: 'Durasi Premium tidak valid' })
    expect(resolvePremiumUntil({ days: -1 }, now)).toEqual({ error: 'Durasi Premium tidak valid' })
    expect(resolvePremiumUntil({ days: 0 }, now)).toEqual({ error: 'Durasi Premium tidak valid' })
  })
  it('days null = cabut Premium', () => {
    expect(resolvePremiumUntil({ days: null }, now)).toEqual({ until: null })
  })
})
