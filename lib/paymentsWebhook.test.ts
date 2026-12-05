/** Webhook PG: tanda tangan, payload, dan pemetaan hasil penerapan (applyPaymentResult dipalsukan). */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createHmac } from 'node:crypto'

const state = vi.hoisted(() => ({ order: [] as unknown[], apply: vi.fn() }))
vi.mock('@/lib/db', () => {
  const chain: unknown = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === 'then') return (res: (v: unknown) => unknown) => Promise.resolve(state.order).then(res)
      return () => chain
    },
  })
  return { db: chain }
})
vi.mock('@/lib/premium.server', () => ({ applyPaymentResult: state.apply }))

import { POST } from '@/app/api/payments/webhook/[provider]/route'

const SECRET = 'whsec-test'
const sign = (body: string) => createHmac('sha256', SECRET).update(body).digest('hex')
const call = (provider: string, body: unknown, sig?: string) => {
  const raw = JSON.stringify(body)
  return POST(new NextRequest(`http://localhost/api/payments/webhook/${provider}`, { method: 'POST', headers: { 'x-signature': sig ?? sign(raw) }, body: raw }), { params: Promise.resolve({ provider }) })
}
const ID = '11111111-2222-3333-4444-555555555555'

beforeEach(() => {
  process.env.PAYMENT_WEBHOOK_SECRET = SECRET
  state.order = [{ id: ID }]
  state.apply.mockReset()
  state.apply.mockResolvedValue({ ok: true, changed: true, status: 'paid' })
})

describe('POST /api/payments/webhook/[provider]', () => {
  it('provider tidak dikenal atau placeholder (tidak menerima webhook luar) → 404', async () => {
    expect((await call('midtrans', {})).status).toBe(404)
    expect((await call('placeholder', {})).status).toBe(404)
  })
  it('tanda tangan salah → 401 dan tidak ada yang diterapkan', async () => {
    const res = await call('url_template', { orderId: ID, status: 'paid', amountIdr: 1 }, 'deadbeef')
    expect(res.status).toBe(401)
    expect(state.apply).not.toHaveBeenCalled()
  })
  it('payload tidak lengkap → 400', async () => {
    expect((await call('url_template', { orderId: ID, status: 'selesai', amountIdr: 1 })).status).toBe(400)
  })
  it('tanda tangan benar → hasil diterapkan dengan nominal dari PG', async () => {
    const res = await call('url_template', { orderId: ID, status: 'paid', amountIdr: 249000, method: 'QRIS' })
    expect(res.status).toBe(200)
    expect(state.apply).toHaveBeenCalledWith(ID, expect.objectContaining({ status: 'paid', amountIdr: 249000, method: 'QRIS' }))
  })
  it('nominal tidak cocok → 400 (ditolak server)', async () => {
    state.apply.mockResolvedValue({ ok: false, code: 'amount_mismatch' })
    expect((await call('url_template', { orderId: ID, status: 'paid', amountIdr: 5 })).status).toBe(400)
  })
  it('pesanan tidak ditemukan → 404', async () => {
    state.order = []
    expect((await call('url_template', { orderId: ID, status: 'paid', amountIdr: 249000 })).status).toBe(404)
  })
})
