import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({ dbTouched: false }))
vi.mock('@/lib/db', () => ({
  db: new Proxy({}, { get() { state.dbTouched = true; throw new Error('database tidak boleh disentuh') } }),
}))

import { DELETE, GET, POST } from '@/app/api/admin/route'

const src = await import('node:fs').then(fs => fs.readFileSync('app/api/admin/route.ts', 'utf8'))
// login_verify = langkah kedua login: belum punya sesi, dijaga oleh challenge dari langkah password.
const PUBLIC = ['login', 'login_verify', 'logout']
const id = '00000000-0000-0000-0000-000000000000'

/** Aksi dibaca dari kodenya, supaya aksi baru yang lupa dijaga langsung ketahuan. */
function actionsOf(method: string) {
  const body = src.split(`export async function ${method}(`)[1].split('export async function ')[0]
  return [...body.matchAll(/action === '([a-z0-9_]+)'/g)].map(m => m[1]).filter(a => !PUBLIC.includes(a))
}

beforeEach(() => { state.dbTouched = false })

describe('/api/admin tanpa login admin', () => {
  for (const [method, handler] of Object.entries({ GET, POST, DELETE })) {
    for (const action of actionsOf(method)) {
      it(`${method} ${action} → 401`, async () => {
        const res = await handler(new NextRequest(`http://localhost/api/admin?action=${action}&user_id=${id}`, {
          method, body: method === 'GET' ? undefined : JSON.stringify({ userId: id, id, adminPassword: 'x', newPassword: 'abcdef', username: 'abc', password: 'abcdef' }),
        }))
        expect(res.status).toBe(401)
        expect(state.dbTouched).toBe(false)
      })
    }
  }
})
