import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({ passwordOk: true, deleted: [] as string[] }))

vi.mock('@/lib/db', () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ passwordHash: 'h' }] }) }) }) },
}))
vi.mock('@/lib/auth', () => ({
  extractToken: (h: string | null) => h?.replace('Bearer ', '') ?? null,
  verifyToken: async () => ({ userId: 'u1', username: 'a', role: 'user' }),
}))
vi.mock('@/lib/password.mjs', () => ({ hashPassword: async () => 'h', verifyPassword: async () => state.passwordOk }))
vi.mock('@/lib/accountDeletion.server', () => ({ deleteAccount: async (id: string) => { state.deleted.push(id) } }))

import { POST } from '@/app/api/user/route'

const call = (body: unknown, token: string | null = 'tok') =>
  POST(new NextRequest('http://x/api/user?action=delete_account', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  }))

describe('POST /api/user?action=delete_account', () => {
  beforeEach(() => { state.passwordOk = true; state.deleted = [] })

  it('tanpa token → 401', async () => {
    expect((await call({ password: 'x' }, null)).status).toBe(401)
    expect(state.deleted).toEqual([])
  })

  it('tanpa password → 400', async () => {
    expect((await call({})).status).toBe(400)
    expect(state.deleted).toEqual([])
  })

  it('password salah → 403 wrong_password, akun tidak dihapus', async () => {
    state.passwordOk = false
    const res = await call({ password: 'salah' })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ code: 'wrong_password' })
    expect(state.deleted).toEqual([])
  })

  it('password benar → hanya akun yang login yang dihapus', async () => {
    const res = await call({ password: 'benar', userId: 'u2' })
    expect(res.status).toBe(200)
    expect(state.deleted).toEqual(['u1'])
  })
})
