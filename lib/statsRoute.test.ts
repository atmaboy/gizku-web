/** Gating & bentuk respons /api/stats?action=summary untuk revamp Progres (database dan auth dipalsukan). */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { DEFAULT_GOALS_CONFIG } from '@/lib/goalsConfig'

const state = vi.hoisted(() => ({ results: [] as unknown[], cfg: null as unknown }))

vi.mock('@/lib/db', () => {
  const chain: unknown = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'then') {
        const r = state.results.length ? state.results.shift() : []
        return (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(r).then(res, rej)
      }
      return () => chain
    },
  })
  return { db: chain }
})
vi.mock('@/lib/auth', () => ({
  extractToken: (h: string | null) => (h?.startsWith('Bearer ') ? h.slice(7) : null),
  verifyToken: async () => ({ userId: 'user-1', username: 'u', role: 'user' }),
}))
vi.mock('@/lib/goalsConfig.server', () => ({ getGoalsConfig: async () => state.cfg }))
vi.mock('@/lib/goals.server', async () => {
  const real = await vi.importActual<typeof import('@/lib/goals.server')>('@/lib/goals.server')
  return {
    isPremiumNow: real.isPremiumNow,
    resolveGoal: async () => ({ kcal: 2000, protein: 100, carbs: 250, fat: 67, source: 'default', macroSource: 'default' }),
  }
})

import { GET } from '@/app/api/stats/route'
import { todayISO, addDaysISO } from '@/lib/utils'

const userRow = (premium: boolean) => [{
  premiumUntil: premium ? new Date(Date.now() + 86_400_000) : null, gender: 'f', birthDate: '1994-05-17',
}]
const req = (qs: string) => new NextRequest(`http://localhost/api/stats?${qs}`, { headers: { Authorization: 'Bearer t' } })
const meal = (daysAgo: number, kcal: number) => ({
  loggedAt: new Date(`${addDaysISO(todayISO(), -daysAgo)}T05:00:00.000Z`), kcal, dishNames: ['Nasi'], protein: '10', carbs: '20', fat: '5',
})

beforeEach(() => { state.results.length = 0; state.cfg = structuredClone(DEFAULT_GOALS_CONFIG) })

describe('daily', () => {
  it('gratis: hari ini saja, tanpa hari lain, pastLocked true', async () => {
    state.results.push(userRow(false), [meal(0, 1540)])
    const res = await GET(req('action=summary&period=daily'))
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(d.days).toHaveLength(1)
    expect(d.days[0].date).toBe(todayISO())
    expect(d.pastLocked).toBe(true)
    expect(d.past5).toBeNull()
    expect(d.totalKcal).toBe(1540)
  })
  it('gratis meminta hari lain → 403 premium_required', async () => {
    state.results.push(userRow(false))
    const res = await GET(req(`action=summary&period=daily&date=${addDaysISO(todayISO(), -1)}`))
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('premium_required')
  })
  it('premium: 6 titik, past5 terisi, detail untuk date yang dipilih', async () => {
    const sel = addDaysISO(todayISO(), -2)
    state.results.push(userRow(true), [meal(2, 1800), meal(1, 2100), meal(0, 900)])
    const d = await (await GET(req(`action=summary&period=daily&date=${sel}`))).json()
    expect(d.days).toHaveLength(6)
    expect(d.pastLocked).toBe(false)
    expect(d.date).toBe(sel)
    expect(d.totalKcal).toBe(1800)
    expect(d.past5.loggedDays).toBe(2)
  })
  it('premium: date di luar jendela dipaksa ke end', async () => {
    state.results.push(userRow(true), [meal(0, 900)])
    const d = await (await GET(req(`action=summary&period=daily&date=${addDaysISO(todayISO(), -30)}`))).json()
    expect(d.date).toBe(todayISO())
  })
  it('dailyPast dimatikan: semua user hanya hari ini, pastLocked false', async () => {
    ;(state.cfg as typeof DEFAULT_GOALS_CONFIG).features.dailyPast.on = false
    state.results.push(userRow(false), [meal(0, 500)])
    const d = await (await GET(req(`action=summary&period=daily&date=${addDaysISO(todayISO(), -1)}`))).json()
    expect(d.days).toHaveLength(1)
    expect(d.pastLocked).toBe(false)
    expect(d.date).toBe(todayISO())
  })
})

describe('weekly & monthly', () => {
  it('gratis → 403 premium_required (tetap)', async () => {
    state.results.push(userRow(false))
    expect((await GET(req('action=summary&period=weekly'))).status).toBe(403)
    state.results.push(userRow(false))
    expect((await GET(req('action=summary&period=monthly'))).status).toBe(403)
  })
  it('weekly premium: 4 minggu + summary4 + field lama (days 7, totalKcal)', async () => {
    state.results.push(userRow(true), [meal(0, 1000)])
    const d = await (await GET(req('action=summary&period=weekly'))).json()
    expect(d.weeks).toHaveLength(4)
    expect(d.weeks[3].isCurrent).toBe(true)
    expect(d.days).toHaveLength(7)
    expect(d.summary4).toBeDefined()
    expect(d.targetKcal).toBe(14000)
  })
  it('monthly premium: 12 bulan + year + field lama (days, weeks 7)', async () => {
    state.results.push(userRow(true), [meal(0, 1000)])
    const d = await (await GET(req('action=summary&period=monthly'))).json()
    expect(d.months).toHaveLength(12)
    expect(d.year).toBeDefined()
    expect(d.weeks).toHaveLength(7)
    expect(d.days.length).toBeGreaterThanOrEqual(28)
  })
  it('tanggal tidak valid → 400', async () => {
    state.results.push(userRow(true))
    expect((await GET(req('action=summary&period=weekly&end=2026-13-99'))).status).toBe(400)
  })
})
