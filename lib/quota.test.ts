/** Berjalan di Postgres asli (PGlite): kuota tidak bisa dilewati request bersamaan. */
import { describe, expect, it, vi, beforeAll } from 'vitest'

const h = vi.hoisted(() => ({ exec: null as unknown as (q: string) => Promise<unknown> }))
vi.mock('@/lib/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite')
  const { drizzle } = await import('drizzle-orm/pglite')
  const pg = new PGlite()
  h.exec = q => pg.exec(q)
  return { db: drizzle(pg) }
})

import { reserveDailyQuota, refundDailyQuota, isNonFoodRefundable } from '@/lib/quota'

const ID = '00000000-0000-0000-0000-000000000001'
beforeAll(async () => {
  await h.exec('create table daily_usage (user_id uuid not null, date date not null, count integer not null default 0, primary key (user_id, date))')
}, 30_000)

describe('reserveDailyQuota', () => {
  it('10 request bersamaan dengan limit 1: hanya 1 lolos', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => reserveDailyQuota(ID, '2026-01-01', 1)))
    expect(results.filter(r => r !== null)).toEqual([1])
  })

  it('jatah yang dikembalikan bisa dipakai lagi, limit 0 selalu ditolak', async () => {
    await refundDailyQuota(ID, '2026-01-01')
    expect(await reserveDailyQuota(ID, '2026-01-01', 1)).toBe(1)
    expect(await reserveDailyQuota(ID, '2026-01-02', 0)).toBeNull()
  })

  it('foto bukan makanan gratis maksimal 5 kali sehari', () => {
    const results = Array.from({ length: 6 }, () => isNonFoodRefundable(ID, '2026-01-01'))
    expect(results).toEqual([true, true, true, true, true, false])
  })
})
