/** API Gizku 2.0: ringkasan harian, riwayat per tanggal, foto ulang, ganti email, dan kode 429/503. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { DEFAULT_GOALS_CONFIG } from '@/lib/goalsConfig'

type Call = { op: string; args: unknown[] }
const state = vi.hoisted(() => ({
  calls: [] as { op: string; args: unknown[] }[], results: [] as unknown[], cfg: null as unknown,
  sent: [] as { email: string }[], ai: null as unknown,
}))

vi.mock('@/lib/db', () => {
  const chain: unknown = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'then') {
        const r = state.results.length ? state.results.shift() : []
        return (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(r).then(res, rej)
      }
      if (prop === 'transaction') return (fn: (tx: unknown) => unknown) => fn(chain)
      return (...args: unknown[]) => { state.calls.push({ op: String(prop), args }); return chain }
    },
  })
  return { db: chain }
})
vi.mock('@/lib/auth', () => ({
  extractToken: (h: string | null) => (h?.startsWith('Bearer ') ? h.slice(7) : null),
  verifyToken: async () => ({ userId: 'user-1', username: 'u', role: 'user' }),
}))
vi.mock('@/lib/goalsConfig.server', () => ({ getGoalsConfig: async () => state.cfg }))
vi.mock('@/lib/goals.server', () => ({ resolveGoal: async () => ({ kcal: 1800 }), isPremiumNow: () => false }))
vi.mock('@/lib/admin', () => ({ getGlobalLimit: async () => 5, getCfg: async () => 'key' }))
vi.mock('@/lib/limitLedger', () => ({ computeEffectiveLimit: async () => 5 }))
vi.mock('@/lib/maintenance', () => ({ checkMaintenance: async () => ({ enabled: false }), maintenanceResponse: () => new Response() }))
vi.mock('@/lib/email', () => ({ sendEmail: async (m: { to: string }) => { state.sent.push({ email: m.to }) } }))
vi.mock('@/lib/password.mjs', () => ({ hashPassword: async () => 'h', verifyPassword: async (p: string) => p === 'rahasia1' }))
vi.mock('@/lib/emailChangeNotice', () => ({ sendEmailChangeNotice: () => {} }))
vi.mock('@/lib/emailDomain.server', () => ({ isFakeEmail: () => false }))
vi.mock('@anthropic-ai/sdk', () => ({
  default: class { messages = { create: async () => { throw state.ai } } },
}))

import { GET as historyGet, POST as historyPost } from '@/app/api/history/route'
import { POST as userPost } from '@/app/api/user/route'
import { POST as analyzePost } from '@/app/api/analyze/route'
import { consumeToken, resendVerification } from '@/lib/emailVerification'
import { dayWindow, groupByWibDay } from '@/lib/historyDays'
import { todayISO, addDaysISO } from '@/lib/utils'

const headers = { Authorization: 'Bearer t', 'Content-Type': 'application/json' }
const req = (url: string, method = 'GET', body?: unknown) =>
  new NextRequest(`http://localhost${url}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
const ops = (name: string) => state.calls.filter((c: Call) => c.op === name)
const meal = (date: string, kcal = 300) => ({
  id: `m-${date}-${kcal}`, loggedAt: new Date(`${date}T05:00:00.000Z`),
  totalCalories: kcal, totalProtein: '10.5', totalCarbs: '20', totalFat: '5',
})

beforeEach(() => {
  state.calls.length = 0; state.results.length = 0; state.sent.length = 0
  state.cfg = structuredClone(DEFAULT_GOALS_CONFIG)
})

describe('C1 ?action=day', () => {
  it('returns the day, its totals, the target, and Monday to Sunday markers only', async () => {
    state.results.push([meal('2026-12-24'), meal('2026-12-24', 600)], [meal('2026-12-21'), meal('2026-12-24')])
    const d = await (await historyGet(req('/api/history?action=day&date=2026-12-24'))).json()
    expect(d.summary).toEqual({ totalCalories: 900, totalProtein: 21, totalCarbs: 40, totalFat: 10 })
    expect(d.targetKcal).toBe(1800)
    expect(d.week).toHaveLength(7)
    expect(d.week[0]).toEqual({ date: '2026-12-21', logged: true })
    expect(d.week[6]).toEqual({ date: '2026-12-27', logged: false })
    expect(Object.keys(d.week[3]).sort()).toEqual(['date', 'logged'])
  })
  it('has no target when Goals is switched off', async () => {
    ;(state.cfg as typeof DEFAULT_GOALS_CONFIG).enabled = false
    const d = await (await historyGet(req('/api/history?action=day&date=2026-12-24'))).json()
    expect(d.targetKcal).toBeNull()
  })
  it('rejects a broken date', async () => {
    expect((await historyGet(req('/api/history?action=day&date=kemarin'))).status).toBe(400)
  })
})

describe('C2 ?action=days', () => {
  it('pages by date, three dates at a time, newest first', async () => {
    const dates = [0, 1, 3, 5].map(n => addDaysISO(todayISO(), -n))
    state.results.push(dates.map(d => meal(d)), [meal(dates[3])])
    const d = await (await historyGet(req('/api/history?action=days&days=10&page=2'))).json()
    expect(d).toMatchObject({ page: 2, totalPages: 2, totalDays: 4 })
    expect(d.days).toHaveLength(1)
    expect(d.days[0]).toMatchObject({ date: dates[3], count: 1, totalCalories: 300 })
  })
  it('window includes today and clamps silly values', () => {
    expect(dayWindow('10', null, '2026-12-25')).toEqual({ days: 10, page: 1, from: '2026-12-16' })
    expect(dayWindow('999', '-3', '2026-12-25')).toMatchObject({ days: 31, page: 1 })
  })
  it('groups on the WIB day, not the UTC day', () => {
    const late = { ...meal('2026-12-24'), loggedAt: new Date('2026-12-24T18:00:00.000Z') } // 01.00 WIB tgl 25
    expect(groupByWibDay([late])[0].date).toBe('2026-12-25')
  })
})

describe('C3 retake (replacesId)', () => {
  const oldId = '11111111-1111-4111-8111-111111111111'
  const logged = new Date('2026-12-20T05:00:00.000Z')
  const flagged = { id: oldId, loggedAt: logged, scannedAt: logged, rawAnalysis: { imageSource: 'screenshot' } }
  const body = { analysis: { dishes: [{ name: 'Soto' }], total: { calories: 300 } }, imageHash: 'h', replacesId: oldId }

  it('saves the new meal on the old date and marks the old one replaced', async () => {
    state.results.push([], [flagged], [{ id: 'new' }], [])
    const res = await historyPost(req('/api/history', 'POST', body))
    expect(res.status).toBe(200)
    expect((ops('values')[0].args[0] as { loggedAt: Date }).loggedAt).toEqual(logged)
    const set = ops('set')[0].args[0] as { replacedBy: string; deletedAt: Date }
    expect(set.replacedBy).toBe('new')
    expect(set.deletedAt).toBeInstanceOf(Date)
  })
  it('refuses a meal that was a direct camera photo, and changes nothing', async () => {
    state.results.push([], [{ ...flagged, rawAnalysis: { imageSource: 'camera_photo' } }])
    const res = await historyPost(req('/api/history', 'POST', body))
    expect(res.status).toBe(400)
    expect(ops('insert')).toHaveLength(0)
    expect(ops('update')).toHaveLength(0)
  })
  it('refuses a meal that is not theirs or already deleted', async () => {
    state.results.push([], [])
    expect((await historyPost(req('/api/history', 'POST', body))).status).toBe(400)
    expect(ops('insert')).toHaveLength(0)
  })
  it('a duplicate save never marks the old meal', async () => {
    state.results.push([{ id: 'already' }])
    const d = await (await historyPost(req('/api/history', 'POST', body))).json()
    expect(d.meal.id).toBe('already')
    expect(ops('update')).toHaveLength(0)
  })
})

describe('C4 safe email change', () => {
  const post = () => userPost(req('/api/user?action=update_email', 'POST', { email: 'baru@contoh.id', password: 'rahasia1' }))

  it.each([[undefined, 400, 'password_required'], ['salah', 403, 'wrong_password']])('refuses password %s and changes nothing', async (password, status, code) => {
    state.results.push([], [{ passwordHash: 'h' }])
    const res = await userPost(req('/api/user?action=update_email', 'POST', { email: 'baru@contoh.id', password }))
    expect(res.status).toBe(status)
    expect((await res.json()).code).toBe(code)
    expect(ops('update')).toHaveLength(0)
  })
  it('a link for a previous address never verifies the current one', async () => {
    state.results.push([{ id: 't', userId: 'user-1', email: 'lama@contoh.id', consumedAt: null, expiresAt: new Date(Date.now() + 3600_000) }], [{ email: 'lain@contoh.id', emailVerifiedAt: null, pendingEmail: null }])
    expect(await consumeToken('raw')).toBe('expired')
    expect(ops('update')).toHaveLength(0)
  })
  it('keeps a verified email and parks the new one', async () => {
    state.results.push([], [{ emailVerifiedAt: new Date() }])
    const d = await (await post()).json()
    expect(d.pendingEmail).toBe('baru@contoh.id')
    const set = ops('set')[0].args[0] as Record<string, unknown>
    expect(set.pendingEmail).toBe('baru@contoh.id')
    expect('email' in set).toBe(false)
    expect('emailVerifiedAt' in set).toBe(false)
  })
  it('changes an unverified email right away, like before', async () => {
    state.results.push([], [{ emailVerifiedAt: null }])
    await post()
    expect(ops('set')[0].args[0]).toMatchObject({ email: 'baru@contoh.id', emailVerifiedAt: null, pendingEmail: null })
  })
  const token = (email: string) => ({ id: 't', userId: 'user-1', email, consumedAt: null, expiresAt: new Date(Date.now() + 3600_000) })
  const account = { email: 'lama@contoh.id', emailVerifiedAt: new Date(), pendingEmail: 'baru@contoh.id' }

  it('the link sent to the new address moves it into place', async () => {
    state.results.push([token('baru@contoh.id')], [account], [])
    expect(await consumeToken('raw')).toBe('success')
    expect(ops('set')[0].args[0]).toMatchObject({ email: 'baru@contoh.id', pendingEmail: null })
  })
  it('does not take an address another account got in the meantime', async () => {
    state.results.push([token('baru@contoh.id')], [account], [{ id: 'user-2' }])
    expect(await consumeToken('raw')).toBe('error')
    expect(ops('update')).toHaveLength(0)
  })
  it('a link for a cancelled address does not claim success', async () => {
    state.results.push([token('baru@contoh.id')], [{ ...account, pendingEmail: null }])
    expect(await consumeToken('raw')).toBe('expired')
    expect(ops('update')).toHaveLength(0)
  })
  it('resend goes to the pending address', async () => {
    state.results.push([{ ...account, username: 'u' }], [], [])
    expect(await resendVerification('user-1')).toEqual({ ok: true })
    expect(state.sent[0].email).toBe('baru@contoh.id')
  })
  it('cancel clears the pending address and kills its links', async () => {
    state.results.push([{ pendingEmail: 'baru@contoh.id' }])
    const res = await userPost(req('/api/user?action=cancel_email_change', 'POST'))
    expect(res.status).toBe(200)
    expect(ops('set')[0].args[0]).toMatchObject({ pendingEmail: null })
    expect(ops('set')[1].args[0]).toHaveProperty('consumedAt')
  })
})

describe('C5 analyze: quota and AI busy are different answers', () => {
  const analyze = () => analyzePost(req('/api/analyze', 'POST', { image: 'abc' }))
  it('quota used up stays 429 with code quota_exceeded', async () => {
    state.results.push([{ dailyLimit: 5, premiumUntil: null }], [{ count: 5 }])
    const res = await analyze()
    expect(res.status).toBe(429)
    expect((await res.json()).code).toBe('quota_exceeded')
  })
  it('an Anthropic rate limit is 503 ai_busy', async () => {
    state.ai = Object.assign(new Error('rate'), { status: 429 })
    state.results.push([{ dailyLimit: 5, premiumUntil: null }], [], [], [{ count: 1 }])
    const res = await analyze()
    expect(res.status).toBe(503)
    expect((await res.json()).code).toBe('ai_busy')
    expect(ops('update')).toHaveLength(1) // jatah yang dipesan dikembalikan
  })
})
