/** /api/premium: hak beli, pengaman P3 (tidak ada insert saat belum siap), dan checkout placeholder. Database dan auth dipalsukan. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { DEFAULT_GOALS_CONFIG, type GoalsConfig } from '@/lib/goalsConfig'

const state = vi.hoisted(() => ({ results: [] as unknown[], calls: [] as string[], cfg: null as unknown }))

vi.mock('@/lib/db', () => {
  const chain: unknown = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'then') {
        const r = state.results.length ? state.results.shift() : []
        return (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(r).then(res, rej)
      }
      return () => { state.calls.push(String(prop)); return chain }
    },
  })
  return { db: chain }
})
vi.mock('@/lib/auth', () => ({
  extractToken: (h: string | null) => (h?.startsWith('Bearer ') ? h.slice(7) : null),
  verifyToken: async () => ({ userId: 'user-1', username: 'u', role: 'user' }),
}))
vi.mock('@/lib/admin', () => ({ getGlobalLimit: async () => 3 }))
vi.mock('@/lib/goalsConfig.server', () => ({ getGoalsConfig: async () => state.cfg }))

import { GET, POST } from '@/app/api/premium/route'

const sale = (over: Record<string, unknown> = {}, pay: Record<string, unknown> = {}) => {
  const c = structuredClone(DEFAULT_GOALS_CONFIG) as GoalsConfig
  c.premiumSale = {
    ...c.premiumSale, mode: 'open', platforms: { android: true, ios: false },
    payment: { ...c.premiumSale.payment, ...pay }, ...over,
  } as GoalsConfig['premiumSale']
  return c
}
const readyPay = { enabled: true, provider: 'placeholder', checkoutUrlTemplate: 'https://staging.gizku.com/pay/checkout/{orderId}' }
const user = (premiumUntil: Date | null = null) => [{ email: 'a@b.com', premiumUntil }]
const get = (qs: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost/api/premium?${qs}`, { headers: { Authorization: 'Bearer t', ...headers } })
const post = (qs: string, body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost/api/premium?${qs}`, { method: 'POST', headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })

beforeEach(() => {
  state.results.length = 0; state.calls.length = 0; state.cfg = sale()
  process.env.PAYMENT_SANDBOX = '1'; process.env.JWT_SECRET = 'test-secret'
})

describe('GET plans', () => {
  it('belum boleh beli (mode soon) → 403 not_available, harga tidak bocor', async () => {
    state.cfg = sale({ mode: 'soon' })
    state.results.push(user())
    const res = await GET(get('action=plans&platform=android'))
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ code: 'not_available' })
  })
  it('platform tidak aktif (ios mati) → 403', async () => {
    state.results.push(user())
    expect((await GET(get('action=plans&platform=ios'))).status).toBe(403)
  })
  it('boleh beli → paket aktif + kuota + currentPremiumUntil', async () => {
    state.results.push(user())
    const res = await GET(get('action=plans', { 'x-app-platform': 'android' }))
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(d.plans.map((p: { key: string }) => p.key)).toEqual(['m1', 'm3', 'm12'])
    expect(d).toMatchObject({ defaultPlan: 'm12', feeIdr: 0, premiumDailyQuota: 10, freeDailyQuota: 3, currentPremiumUntil: null })
    expect(d.plans[2]).toMatchObject({ priceIdr: 249000, perMonthIdr: 20750, savePct: 28 })
  })
  it('masih Premium → currentPremiumUntil terisi (banner perpanjang)', async () => {
    const until = new Date(Date.now() + 30 * 86_400_000)
    state.results.push(user(until))
    const d = await (await GET(get('action=plans&platform=android'))).json()
    expect(d.currentPremiumUntil).toBe(until.toISOString())
  })
})

describe('POST checkout · pengaman P3', () => {
  it('tester saja & email bukan tester → 403, tanpa insert', async () => {
    state.cfg = sale({ mode: 'tester', testers: ['qa@gizku.com'] }, readyPay)
    state.results.push(user())
    const res = await POST(post('action=checkout', { planKey: 'm12', platform: 'android' }))
    expect(res.status).toBe(403)
    expect(state.calls).not.toContain('insert')
  })
  it('pembayaran nonaktif → 409 payment_unavailable + reason, TIDAK ada pesanan', async () => {
    state.cfg = sale({}, { enabled: false })
    state.results.push(user())
    const res = await POST(post('action=checkout', { planKey: 'm12', platform: 'android' }))
    const d = await res.json()
    expect(res.status).toBe(409)
    expect(d).toMatchObject({ code: 'payment_unavailable', reason: 'disabled' })
    expect(state.calls).not.toContain('insert')
  })
  it('URL tidak valid → 409 bad_url, tanpa insert', async () => {
    state.cfg = sale({}, { ...readyPay, checkoutUrlTemplate: 'http://x.com/{orderId}' })
    state.results.push(user())
    const res = await POST(post('action=checkout', { planKey: 'm12', platform: 'android' }))
    expect((await res.json()).reason).toBe('bad_url')
    expect(state.calls).not.toContain('insert')
  })
  it('placeholder di production (tanpa PAYMENT_SANDBOX) → no_provider, tanpa insert', async () => {
    delete process.env.PAYMENT_SANDBOX
    state.cfg = sale({}, readyPay)
    state.results.push(user())
    const res = await POST(post('action=checkout', { planKey: 'm12', platform: 'android' }))
    expect((await res.json()).reason).toBe('no_provider')
    expect(state.calls).not.toContain('insert')
  })
  it('paket tidak aktif / tidak dikenal → 400 invalid_plan, tanpa insert', async () => {
    state.cfg = sale({ plans: DEFAULT_GOALS_CONFIG.premiumSale.plans.map(p => ({ ...p, active: p.key !== 'm3' })) }, readyPay)
    state.results.push(user())
    const res = await POST(post('action=checkout', { planKey: 'm3', platform: 'android' }))
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ code: 'invalid_plan' })
    expect(state.calls).not.toContain('insert')
  })
})

describe('POST checkout · siap (placeholder + sandbox)', () => {
  const order = {
    id: '11111111-2222-3333-4444-555555555555', orderNo: 'GZ-261205-0001', userId: 'user-1', planKey: 'm12', months: 12, priceIdr: 249000, feeIdr: 0, totalIdr: 249000,
    status: 'pending', failureReason: null, provider: 'placeholder', providerRef: null, checkoutUrl: null, method: null, platform: 'android',
    periodStart: null, periodEnd: null, expiresAt: new Date(Date.now() + 24 * 3600_000), paidAt: null, rawLastEvent: null, createdAt: new Date(), updatedAt: new Date(),
  }
  it('membuat pesanan dengan snapshot harga dari SERVER dan mengembalikan checkoutUrl + host yang diizinkan', async () => {
    state.cfg = sale({}, readyPay)
    const saved = { ...order, checkoutUrl: 'https://staging.gizku.com/pay/checkout/x?sig=abc' }
    state.results.push(user(), [], [], [{ n: 0 }], [{ n: 0 }], [order], [saved])
    const res = await POST(post('action=checkout', { planKey: 'm12', platform: 'android', priceIdr: 1 }))
    const d = await res.json()
    expect(res.status).toBe(200)
    expect(state.calls).toContain('insert')
    expect(d.order).toMatchObject({ orderNo: 'GZ-261205-0001', planKey: 'm12', totalIdr: 249000, status: 'pending' })
    expect(d.checkoutUrl).toMatch(/^https:\/\/staging\.gizku\.com\/pay\/checkout\/[0-9a-f-]{36}\?sig=[0-9a-f]{64}$/)
    expect(d.allowedHosts).toContain('staging.gizku.com')
    expect(d.returnUrlPrefix).toMatch(/\/pay\/return$/)
    expect(d.order.estimatedEnd).toBeTruthy()
  })
  it('tombol Bayar ditekan berkali-kali: pesanan pending yang sama dipakai ulang, tanpa insert', async () => {
    state.cfg = sale({}, readyPay)
    const existing = { ...order, checkoutUrl: 'https://staging.gizku.com/pay/checkout/x?sig=abc' }
    state.results.push(user(), [], [existing])
    const res = await POST(post('action=checkout', { planKey: 'm12', platform: 'android' }))
    expect(res.status).toBe(200)
    expect(state.calls).not.toContain('insert')
    expect((await res.json()).order.id).toBe(order.id)
  })
  it('sudah 3 pesanan menunggu → 429 too_many_pending', async () => {
    state.cfg = sale({}, readyPay)
    state.results.push(user(), [], [], [{ n: 3 }])
    const res = await POST(post('action=checkout', { planKey: 'm12', platform: 'android' }))
    expect(res.status).toBe(429)
    expect(state.calls).not.toContain('insert')
  })
})

describe('auth', () => {
  it('tanpa token → 401', async () => {
    expect((await GET(new NextRequest('http://localhost/api/premium?action=plans'))).status).toBe(401)
  })
})
