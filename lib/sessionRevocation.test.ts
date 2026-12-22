/** Berjalan di Postgres asli (PGlite, di memori): route dan verifyToken asli, hanya DB yang diganti. */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { SignJWT } from 'jose'

const h = vi.hoisted(() => ({ pg: null as unknown as { exec: (q: string) => Promise<unknown>; query: <T>(q: string, p?: unknown[]) => Promise<{ rows: T[] }> } }))

vi.mock('@/lib/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite')
  const { drizzle } = await import('drizzle-orm/pglite')
  const pg = new PGlite()
  h.pg = pg as unknown as typeof h.pg
  return { db: drizzle(pg) }
})
vi.mock('@/lib/maintenance', () => ({ checkMaintenance: async () => ({ enabled: false }), maintenanceResponse: () => new Response() }))
vi.mock('@/lib/appClient', () => ({ parseAppClient: () => null, recordAppClient: async () => undefined }))
vi.mock('@/lib/password.mjs', () => ({
  hashPassword: async (p: string) => `hash:${p}`,
  isLegacyHash: (s: string) => s.startsWith('lama:'),
  verifyPassword: async (p: string, s: string) => s === `hash:${p}` || s === `lama:${p}`,
}))

import { signUserToken, signAdminToken, verifyToken } from '@/lib/auth'
import { POST as authPost } from '@/app/api/auth/route'
import { POST as userPost } from '@/app/api/user/route'

const ID = '00000000-0000-0000-0000-000000000001'
const WEEK = 7 * 24 * 60 * 60

const post = (handler: typeof authPost, url: string, body?: unknown, token?: string) =>
  handler(new NextRequest(`http://localhost${url}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  }))

const sign = () => signUserToken({ userId: ID, username: 'budi' })
/** Persis bentuk token sebelum perubahan ini: tanpa iat dan issuedMs. */
const oldFormatToken = (issuedSecondsAgo: number) =>
  new SignJWT({ userId: ID, username: 'budi', role: 'user' })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime(Math.floor(Date.now() / 1000) - issuedSecondsAgo + WEEK)
    .sign(new TextEncoder().encode(process.env.JWT_SECRET || 'fallback-change-in-production-32ch'))
const changedSecondsAgo = (s: number) => h.pg.exec(`update users set password_changed_at = now() - interval '${s} seconds'`)
const tick = () => new Promise(r => setTimeout(r, 5))
const pushActive = async () => (await h.pg.query<{ is_active: boolean }>('select is_active from push_tokens')).rows[0].is_active

beforeAll(async () => {
  const { getTableConfig } = await import('drizzle-orm/pg-core')
  const { users, pushTokens } = await import('@/drizzle/schema')
  for (const table of [users, pushTokens]) {
    const { name, columns } = getTableConfig(table)
    // Default diisi seperlunya saja oleh test; yang dibutuhkan hanya nama dan tipe kolom.
    await h.pg.exec(`create table ${name} (${columns.map(c => `"${c.name}" ${c.getSQLType()}`).join(', ')})`)
  }
}, 30_000)

beforeEach(async () => {
  await h.pg.exec(`delete from users; delete from push_tokens;
    insert into users (id, username, password_hash, is_active, must_change_password) values ('${ID}', 'budi', 'hash:rahasia1', true, false);
    insert into push_tokens (user_id, token, is_active) values ('${ID}', 'ExpoPushToken[x]', true)`)
})

describe('verifyToken', () => {
  it('menerima token kalau password belum pernah diubah, termasuk format lama', async () => {
    await expect(verifyToken(await sign())).resolves.toMatchObject({ userId: ID })
    await expect(verifyToken(await oldFormatToken(3600))).resolves.toMatchObject({ userId: ID })
  })

  it('menolak token yang terbit sebelum password diubah, menerima yang sesudahnya', async () => {
    const before = await sign()
    await tick()
    await changedSecondsAgo(0)
    await tick()
    await expect(verifyToken(before)).rejects.toThrow()
    await expect(verifyToken(await sign())).resolves.toMatchObject({ userId: ID })
  })

  it('token format lama dibandingkan lewat exp', async () => {
    await changedSecondsAgo(3600)
    await expect(verifyToken(await oldFormatToken(7200))).rejects.toThrow()
    await expect(verifyToken(await oldFormatToken(60))).resolves.toMatchObject({ userId: ID })
  })

  it('menolak token akun yang sudah tidak ada', async () => {
    const token = await sign()
    await h.pg.exec('delete from users')
    await expect(verifyToken(token)).rejects.toThrow()
  })

  it('tidak mengeluarkan user saat database gagal dibaca', async () => {
    const token = await sign()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await h.pg.exec('alter table users rename to users_x')
    await expect(verifyToken(token)).resolves.toMatchObject({ userId: ID })
    await h.pg.exec('alter table users_x rename to users')
    log.mockRestore()
  })

  it('token admin tidak diperiksa ke tabel users', async () => {
    await expect(verifyToken(await signAdminToken())).resolves.toMatchObject({ role: 'admin' })
  })
})

describe('jalur ganti password mencabut sesi lama', () => {
  const verifyStatus = async (token: string) => (await post(authPost, '/api/auth?action=verify', undefined, token)).status

  it.each([
    ['app & halaman wajib ganti password', authPost, '/api/auth?action=change_password', { username: 'budi', newPassword: 'rahasia2' }],
    ['Pengaturan web', userPost, '/api/user?action=change_password', { oldPassword: 'rahasia1', newPassword: 'rahasia2' }],
  ])('%s', async (_name, handler, url, body) => {
    const mine = await sign()
    const other = await sign()
    await tick()
    expect((await post(handler, url, body, mine)).status).toBe(200)
    expect(await verifyStatus(mine)).toBe(401)
    expect(await verifyStatus(other)).toBe(401)
    expect(await pushActive()).toBe(false)

    await tick()
    const login = await post(authPost, '/api/auth?action=login', { username: 'budi', password: 'rahasia2' })
    expect(await verifyStatus((await login.json()).token)).toBe(200)
  })

  it('upgrade hash saat login tidak mencabut apa pun', async () => {
    await h.pg.exec("update users set password_hash = 'lama:rahasia1'")
    const other = await sign()
    await tick()
    expect((await post(authPost, '/api/auth?action=login', { username: 'budi', password: 'rahasia1' })).status).toBe(200)
    const { rows } = await h.pg.query<{ password_hash: string; password_changed_at: Date | null }>('select * from users')
    expect(rows[0]).toMatchObject({ password_hash: 'hash:rahasia1', password_changed_at: null })
    expect(await verifyStatus(other)).toBe(200)
    expect(await pushActive()).toBe(true)
  })
})
