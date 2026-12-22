import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const m = vi.hoisted(() => ({ update: vi.fn(), request: vi.fn(async () => ({ status: 'sent', maskedEmail: '**di@gmail.com' })), reset: vi.fn(async () => true) }))
vi.mock('@/lib/db', () => ({ db: { update: m.update, select: vi.fn(), insert: vi.fn() } }))
vi.mock('@/lib/maintenance', () => ({ checkMaintenance: async () => ({ enabled: false }), maintenanceResponse: () => new Response() }))
vi.mock('@/lib/passwordReset', () => ({ requestPasswordReset: m.request, resetPasswordWithToken: m.reset }))

import { POST } from '@/app/api/auth/route'

const call = (action: string, body: unknown, ip = '10.0.0.1') =>
  POST(new NextRequest(`http://localhost/api/auth?action=${action}`, {
    method: 'POST', headers: { 'x-real-ip': ip }, body: JSON.stringify(body),
  }))

beforeEach(() => { m.request.mockClear(); m.reset.mockClear() })

describe('reset_password lama', () => {
  it('menolak tanpa menyentuh database', async () => {
    const res = await call('reset_password', { username: 'korban', newPassword: 'passwordbaru' })
    expect(res.status).toBe(403)
    expect((await res.json()).error).toContain('gizku.com')
    expect(m.update).not.toHaveBeenCalled()
  })
})

describe('request_password_reset', () => {
  it('dengan email: jawaban sama apa pun hasilnya', async () => {
    const sent = await call('request_password_reset', { identifier: 'ada@gmail.com' }, '10.0.1.1')
    m.request.mockRejectedValueOnce(new Error('resend down'))
    const failed = await call('request_password_reset', { identifier: 'lain@gmail.com' }, '10.0.1.2')
    expect(await sent.json()).toEqual({ status: 'check_email' })
    expect(await failed.json()).toEqual({ status: 'check_email' })
  })

  it('dengan username: status diteruskan, gagal kirim dilaporkan', async () => {
    const sent = await call('request_password_reset', { identifier: 'budi' }, '10.0.3.1')
    expect(await sent.json()).toEqual({ status: 'sent', maskedEmail: '**di@gmail.com' })
    m.request.mockRejectedValueOnce(new Error('resend down'))
    expect((await call('request_password_reset', { identifier: 'ani' }, '10.0.3.2')).status).toBe(502)
  })

  it('identifier wajib', async () => {
    expect((await call('request_password_reset', {}, '10.0.2.1')).status).toBe(400)
    expect(m.request).not.toHaveBeenCalled()
  })

  it('dibatasi per identifier dan per IP', async () => {
    const byName: number[] = []
    for (let i = 0; i < 4; i++) byName.push((await call('request_password_reset', { identifier: 'target' }, `10.1.0.${i}`)).status)
    expect(byName).toEqual([200, 200, 200, 429])

    const byIp: number[] = []
    for (let i = 0; i < 11; i++) byIp.push((await call('request_password_reset', { identifier: `u${i}` }, '10.2.0.1')).status)
    expect(byIp.filter(s => s === 200)).toHaveLength(10)
    expect(byIp[10]).toBe(429)
  })
})

describe('confirm_password_reset', () => {
  it('berhasil dengan token sah', async () => {
    expect((await call('confirm_password_reset', { token: 't', newPassword: 'rahasia1' }, '10.3.0.1')).status).toBe(200)
    expect(m.reset).toHaveBeenCalledWith('t', 'rahasia1')
  })

  it('token tidak berlaku → invalid_reset_token', async () => {
    m.reset.mockResolvedValueOnce(false)
    const res = await call('confirm_password_reset', { token: 't', newPassword: 'rahasia1' }, '10.3.0.2')
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('invalid_reset_token')
  })

  it('tanpa token atau password pendek ditolak', async () => {
    expect((await call('confirm_password_reset', { newPassword: 'rahasia1' }, '10.3.0.3')).status).toBe(400)
    expect((await call('confirm_password_reset', { token: 't', newPassword: '123' }, '10.3.0.3')).status).toBe(400)
    expect(m.reset).not.toHaveBeenCalled()
  })
})
