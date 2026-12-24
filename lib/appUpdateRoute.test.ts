/**
 * /api/app-update dan /api/admin/app-update di Postgres asli (PGlite) dengan sql/031 yang sebenarnya.
 * Versi yang tayang dipalsukan: di repo belum ada versi >= 1.5.0 yang punya tanggal store.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({ pg: null as unknown as { exec: (q: string) => Promise<unknown>; query: <T>(q: string) => Promise<{ rows: T[] }> } }))

vi.mock('@/lib/db', async () => {
  const { PGlite } = await import('@electric-sql/pglite')
  const { drizzle } = await import('drizzle-orm/pglite')
  const pg = new PGlite()
  h.pg = pg as unknown as typeof h.pg
  return { db: drizzle(pg) }
})
vi.mock('@/lib/releaseNotes', () => ({ storeVersions: () => ['1.5.0', '1.6.0'] }))
vi.mock('@/lib/auth', () => ({
  extractToken: (v: string | null) => (v?.startsWith('Bearer ') ? v.slice(7) : null),
  verifyToken: async (t: string) => {
    if (t === 'expired') throw new Error('expired')
    return { userId: t, role: 'user' }
  },
}))
vi.mock('@/lib/admin', async () => {
  const { db } = await import('@/lib/db')
  const { adminConfig } = await import('@/drizzle/schema')
  const { eq } = await import('drizzle-orm')
  return {
    requireAdmin: async () => null,
    assertAdminPassword: async (p: unknown) => (p === 'rahasia' ? null : Response.json({ error: 'Password admin salah' }, { status: 401 })),
    getCfg: async (key: string) => (await db.select().from(adminConfig).where(eq(adminConfig.key, key)))[0]?.value ?? null,
  }
})

import { GET as publicGet } from '@/app/api/app-update/route'
import { GET as adminGet, POST as adminPost } from '@/app/api/admin/app-update/route'
import { invalidateAppUpdateCache } from '@/lib/appUpdate.server'
import { defaultAppUpdateConfig, type PlatformUpdate, type UpdatePlatform } from '@/lib/appUpdate'

const BUDI = '00000000-0000-0000-0000-000000000001'
const SITI = '00000000-0000-0000-0000-000000000002'
const GONE = '00000000-0000-0000-0000-000000000003'

const force = (patch: Partial<PlatformUpdate> = {}): PlatformUpdate => ({
  ...defaultAppUpdateConfig().android, latest: '1.6.0', rollout: true, mode: 'force', upTo: '1.5.0', ...patch,
})
const check = async (token?: string, version = '1.5.0', platform = 'android') => {
  const res = await publicGet(new NextRequest('http://localhost/api/app-update', {
    headers: { 'X-App-Platform': platform, 'X-App-Version': version, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  }))
  return { status: res.status, cache: res.headers.get('cache-control'), body: await res.json() }
}
const post = async (action: string, body: unknown) => {
  const res = await adminPost(new NextRequest(`http://localhost/api/admin/app-update?action=${action}`, { method: 'POST', body: JSON.stringify(body) }))
  return { status: res.status, body: await res.json() }
}
const save = (platform: UpdatePlatform, config: PlatformUpdate, adminPassword = 'rahasia') => post('save', { platform, config, adminPassword })
const overview = async () => (await adminGet(new NextRequest('http://localhost/api/admin/app-update'))).json()

beforeAll(async () => {
  await h.pg.exec(`
    create table users (id uuid primary key, username text unique not null, email text unique, deleted_at timestamptz);
    create table admin_config (id serial primary key, key text unique not null, value text, updated_at timestamptz default now());`)
  await h.pg.exec(readFileSync('sql/031_app_update_log.sql', 'utf8'))
  await h.pg.exec(readFileSync('sql/031_app_update_log.sql', 'utf8')) // idempoten
  await h.pg.exec(`insert into users (id, username, email, deleted_at) values
    ('${BUDI}', 'Budi', 'Budi@Gmail.com', null), ('${SITI}', 'siti', null, null), ('${GONE}', 'deleted-3', null, now())`)
}, 30_000)

beforeEach(async () => {
  await h.pg.exec('delete from admin_config; delete from app_update_log')
  invalidateAppUpdateCache()
})

describe('GET /api/app-update', () => {
  it('answers null when nothing is configured, never cached', async () => {
    expect(await check()).toEqual({ status: 200, cache: 'no-store', body: { update: null } })
  })

  it('answers force, then soft with repeatDays, without any user list', async () => {
    await save('android', force({ audience: 'some', userIds: [BUDI] }))
    const forced = (await check(BUDI)).body.update
    expect(forced).toMatchObject({ kind: 'force', latest: '1.6.0' })
    expect(forced).not.toHaveProperty('repeatDays')
    expect(JSON.stringify(forced)).not.toContain(BUDI)

    await save('android', force({ mode: 'soft', repeatDays: 5 }))
    expect((await check()).body.update).toMatchObject({ kind: 'soft', repeatDays: 5 })
  })

  it('leaves users off the list alone, and treats a bad token as logged out (200, not 401)', async () => {
    await save('android', force({ audience: 'some', userIds: [BUDI] }))
    for (const token of [SITI, undefined, 'expired']) {
      expect(await check(token)).toMatchObject({ status: 200, body: { update: null } })
    }
  })

  it('still answers 200 when the config is broken', async () => {
    await h.pg.exec(`insert into admin_config (key, value) values ('app_update_config', '{oops')`)
    expect(await check()).toMatchObject({ status: 200, body: { update: null } })
  })
})

describe('/api/admin/app-update', () => {
  it('saving Android leaves iOS as it was, and writes one log row', async () => {
    await save('ios', force({ mode: 'soft', storeUrl: 'https://apps.apple.com/app/id123456' }))
    await save('android', force())
    const o = await overview()
    expect(o.config.ios.mode).toBe('soft')
    expect(o.config.android.mode).toBe('force')
    expect(o.log).toHaveLength(2)
    expect(o.log[0]).toMatchObject({ platform: 'android' })
    expect(o.log[0].changes).toContainEqual({ field: 'update', from: 'Mati', to: 'Force ≤1.5.0, semua' })
  })

  it('does not log a save without changes', async () => {
    await save('android', force())
    await save('android', force())
    expect((await overview()).log).toHaveLength(1)
  })

  it('rejects a wrong password, an unchecked rollout, and the 201st user without writing', async () => {
    const many = Array.from({ length: 201 }, (_, i) => `00000000-0000-0000-0001-${String(i).padStart(12, '0')}`)
    expect((await save('android', force(), 'salah')).status).toBe(401)
    expect((await save('android', force({ rollout: false }))).body.error).toBe('Rollout belum 100%')
    expect((await save('android', force({ audience: 'some', userIds: many }))).body.error).toBe('Maksimal 200 user')
    expect((await h.pg.query('select * from admin_config')).rows).toHaveLength(0)
  })

  it('drops deleted users on save and from the overview', async () => {
    await save('android', force({ audience: 'some', userIds: [BUDI, GONE] }))
    const o = await overview()
    expect(o.config.android.userIds).toEqual([BUDI])
    expect(o.usernames).toEqual({ [BUDI]: 'Budi' })
  })

  it('resolves usernames and emails without caring about case', async () => {
    const r = await post('resolve_users', { terms: ['BUDI', 'budi@gmail.com', 'Siti', 'deleted-3', 'siapa'] })
    expect(r.body.found.map((u: { username: string }) => u.username).sort()).toEqual(['Budi', 'siti'])
    expect(r.body.notFound).toEqual(['deleted-3', 'siapa'])
    expect((await post('resolve_users', { terms: Array(501).fill('a') })).status).toBe(400)
  })
})

describe('APP_UPDATE_TEST_VERSIONS', () => {
  it('menambah versi contoh hanya bila diisi, tanpa duplikat dan tanpa nilai ngawur', async () => {
    const { updateVersions } = await import('./appUpdate.server')
    expect(updateVersions('android')).toEqual(['1.5.0', '1.6.0'])
    vi.stubEnv('APP_UPDATE_TEST_VERSIONS', ' 1.10.0, 1.6.0, x, 1.7 ')
    expect(updateVersions('android')).toEqual(['1.5.0', '1.6.0', '1.10.0'])
    vi.unstubAllEnvs()
  })
})

