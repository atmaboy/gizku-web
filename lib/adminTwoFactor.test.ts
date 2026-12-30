/** Verifikasi 2 langkah admin: route asli di atas PGlite, Telegram diganti fetch tiruan. */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({ pg: null as unknown as { exec: (q: string) => Promise<unknown> } }))
vi.mock('@/lib/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite')
  const { drizzle } = await import('drizzle-orm/pglite')
  const pg = new PGlite()
  h.pg = pg as unknown as typeof h.pg
  return { db: drizzle(pg) }
})

import { POST } from '@/app/api/admin/route'

let lastCode = ''
const call = async (action: string, body: unknown, cookie = '') => {
  const res = await POST(new NextRequest(`http://localhost/api/admin?action=${action}`, {
    method: 'POST', headers: cookie ? { cookie } : {}, body: JSON.stringify(body),
  }))
  return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '' }
}
const login = () => call('login', { password: 'rahasia-admin' })
const wrong = () => (lastCode === '000000' ? '111111' : '000000')

beforeAll(async () => {
  await h.pg.exec('create table admin_config (id serial primary key, key text unique not null, value text, updated_at timestamptz default now())')
  vi.stubEnv('ADMIN_DEFAULT_PASSWORD', 'rahasia-admin')
  vi.stubEnv('TELEGRAM_BOT_TOKEN', 't')
  vi.stubEnv('ADMIN_TELEGRAM_CHAT_ID', '1')
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    lastCode = /: (\d{6})/.exec(JSON.parse(init.body).text)?.[1] ?? lastCode
    return new Response('{}')
  })
}, 30_000)

describe('2 langkah admin', () => {
  let backup: string[] = []

  it('mati secara default: password saja cukup', async () => {
    expect((await login()).cookie).toContain('nl_admin_token=')
  })

  it('aktif hanya setelah kode uji benar, dan sesi lama gugur', async () => {
    const old = (await login()).cookie
    await new Promise(r => setTimeout(r, 5))
    const start = await call('2fa_start_enable', { adminPassword: 'rahasia-admin' }, old)
    expect((await call('2fa_confirm_enable', { challengeId: start.data.challengeId, code: wrong() }, old)).status).toBe(400)
    const done = await call('2fa_confirm_enable', { challengeId: start.data.challengeId, code: lastCode }, old)
    backup = done.data.backupCodes
    expect(backup).toHaveLength(8)
    expect((await call('2fa_disable', { adminPassword: 'rahasia-admin' }, old)).status).toBe(401)
  })

  it('password saja tidak lagi memberi sesi; kode Telegram hanya sekali pakai', async () => {
    const step = await login()
    expect(step.cookie).toBe('')
    expect(step.data.twoFactorRequired).toBe(true)
    const body = { challengeId: step.data.challengeId, code: lastCode }
    expect((await call('login_verify', body)).cookie).toContain('nl_admin_token=')
    expect((await call('login_verify', body)).status).toBe(410)
  })

  it('kode cadangan hanya sekali pakai', async () => {
    const use = async () => call('login_verify', { challengeId: (await login()).data.challengeId, code: backup[0] })
    expect((await use()).status).toBe(200)
    expect((await use()).status).toBe(400)
  })

  it('5 kali salah mematikan kode', async () => {
    const { challengeId } = (await login()).data
    for (let i = 0; i < 5; i++) expect((await call('login_verify', { challengeId, code: wrong() })).status).toBe(400)
    expect((await call('login_verify', { challengeId, code: lastCode })).status).toBe(410)
  })

  it('saklar darurat env', async () => {
    vi.stubEnv('ADMIN_2FA_DISABLED', 'true')
    expect((await login()).cookie).toContain('nl_admin_token=')
  })
})
