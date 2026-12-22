/** Berjalan di Postgres asli (PGlite, di memori) dengan migrasi sql/030 yang sebenarnya. */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'

const h = vi.hoisted(() => ({ sent: [] as { to: string; html: string }[], pg: null as unknown as { exec: (q: string) => Promise<unknown>; query: <T>(q: string, p?: unknown[]) => Promise<{ rows: T[] }> } }))

vi.mock('@/lib/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite')
  const { drizzle } = await import('drizzle-orm/pglite')
  const pg = new PGlite()
  h.pg = pg as unknown as typeof h.pg
  return { db: drizzle(pg) }
})
vi.mock('@/lib/email', () => ({ sendEmail: async (m: { to: string; html: string }) => { h.sent.push(m) } }))
vi.mock('@/lib/pushTokens.server', () => ({ deactivatePushTokens: async () => undefined }))
vi.mock('@/lib/password.mjs', () => ({ hashPassword: async (p: string) => `hash:${p}` }))

import { requestPasswordReset, resetPasswordWithToken, MAX_RESET_EMAILS_PER_DAY } from '@/lib/passwordReset'

const ID = '00000000-0000-0000-0000-000000000001'
const tokenFrom = (html: string) => html.match(/#token=([\w-]+)/)![1]
const user = async () => (await h.pg.query<{ password_hash: string; email_verified_at: Date | null; must_change_password: boolean }>('select * from users where id = $1', [ID])).rows[0]
const newToken = async (who = 'budi') => { await requestPasswordReset(who); return tokenFrom(h.sent.at(-1)!.html) }

beforeAll(async () => {
  await h.pg.exec(`create table users (
    id uuid primary key, username text unique not null, password_hash text not null, email text unique,
    is_active boolean not null default true, deleted_at timestamptz, email_verified_at timestamptz,
    password_changed_at timestamptz, password_changed_by text, must_change_password boolean not null default false,
    updated_at timestamptz not null default now())`)
  await h.pg.exec(readFileSync('sql/030_password_reset.sql', 'utf8'))
}, 30_000)

beforeEach(async () => {
  h.sent.length = 0
  await h.pg.exec(`delete from users;
    insert into users (id, username, password_hash, email, must_change_password) values ('${ID}', 'budi', 'lama', 'budi@gmail.com', true)`)
})

describe('requestPasswordReset', () => {
  it('mengirim ke email tersimpan (belum terverifikasi pun), lewat username atau email', async () => {
    await requestPasswordReset(' Budi ')
    await requestPasswordReset('BUDI@gmail.com')
    expect(h.sent.map(m => m.to)).toEqual(['budi@gmail.com', 'budi@gmail.com'])
    expect((await user()).password_hash).toBe('lama')
  })

  it('hanya hash token yang disimpan', async () => {
    const raw = await newToken()
    const { rows } = await h.pg.query<{ token_hash: string }>('select token_hash from password_reset_tokens')
    expect(rows[0].token_hash).not.toBe(raw)
  })

  it('mengembalikan email yang disamarkan', async () => {
    expect(await requestPasswordReset('budi')).toEqual({ status: 'sent', maskedEmail: '**di@gmail.com' })
  })

  it.each([
    ['akun tidak ada', 'select 1', 'siapa', 'not_found'],
    ['tanpa email', 'update users set email = null', 'budi', 'no_email'],
    ['nonaktif', 'update users set is_active = false', 'budi', 'no_email'],
    ['sudah dihapus', 'update users set deleted_at = now()', 'budi', 'not_found'],
  ])('tidak mengirim: %s', async (_name, sql, who, status) => {
    await h.pg.exec(sql)
    expect(await requestPasswordReset(who)).toEqual({ status })
    expect(h.sent).toHaveLength(0)
  })

  it('dibatasi per akun per 24 jam', async () => {
    for (let i = 0; i < MAX_RESET_EMAILS_PER_DAY + 2; i++) await requestPasswordReset('budi')
    expect(h.sent).toHaveLength(MAX_RESET_EMAILS_PER_DAY)
    expect((await requestPasswordReset('budi')).status).toBe('limited')
  })
})

describe('resetPasswordWithToken', () => {
  it('mengganti password, memverifikasi email, dan hanya sekali', async () => {
    const first = await newToken()
    const second = await newToken()
    expect(await resetPasswordWithToken(second, 'rahasia1')).toBe(true)
    const u = await user()
    expect(u.password_hash).toBe('hash:rahasia1')
    expect(u.email_verified_at).not.toBeNull()
    expect(u.must_change_password).toBe(false)
    expect(await resetPasswordWithToken(second, 'rahasia2')).toBe(false)
    expect(await resetPasswordWithToken(first, 'rahasia2')).toBe(false)
    expect((await user()).password_hash).toBe('hash:rahasia1')
  })

  it('dua request bersamaan: hanya satu yang berhasil', async () => {
    const raw = await newToken()
    const results = await Promise.all([resetPasswordWithToken(raw, 'aaaaaa'), resetPasswordWithToken(raw, 'bbbbbb')])
    expect(results.filter(Boolean)).toHaveLength(1)
  })

  it.each([
    ['kedaluwarsa', "update password_reset_tokens set expires_at = now() - interval '1 second'"],
    ['email diganti', "update users set email = 'baru@gmail.com'"],
    ['password sudah diubah', 'update users set password_changed_at = now()'],
    ['akun nonaktif', 'update users set is_active = false'],
    ['akun dihapus', 'update users set deleted_at = now()'],
  ])('ditolak: %s', async (_name, sql) => {
    const raw = await newToken()
    await h.pg.exec(sql)
    expect(await resetPasswordWithToken(raw, 'rahasia1')).toBe(false)
    expect((await user()).password_hash).toBe('lama')
  })

  it('token asal ditolak', async () => {
    expect(await resetPasswordWithToken('asal', 'rahasia1')).toBe(false)
  })
})
