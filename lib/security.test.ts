/** Regresi temuan audit keamanan 25 Des 2026. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const state = vi.hoisted(() => ({ dbTouched: false }))
vi.mock('@/lib/db', () => ({
  db: new Proxy({}, { get() { state.dbTouched = true; throw new Error('database tidak boleh disentuh') } }),
}))

import { POST as announce } from '@/app/api/announcement/route'
import { GET as cron } from '@/app/api/cron/prune-notifications/route'
import { getJwtSecret } from '@/lib/jwtSecret'
import { checkImageDataUrl, checkBase64Image, MAX_IMAGE_BYTES } from '@/lib/imageUpload'
import { checkSharedSecret } from '@/lib/sharedSecret'
import { createKeyedLimit } from '@/lib/rateLimiter'

afterEach(() => vi.unstubAllEnvs())

it('pengumuman tidak bisa diubah tanpa login admin', async () => {
  const res = await announce(new NextRequest('http://localhost/api/announcement', {
    method: 'POST', headers: { Authorization: 'Bearer x' }, body: JSON.stringify({ title: 'x' }),
  }))
  expect(res.status).toBe(401)
  expect(state.dbTouched).toBe(false)
})

describe('secret kosong menutup endpoint', () => {
  it('cron menjawab 503 tanpa CRON_SECRET, 401 kalau salah', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await cron(new NextRequest('http://localhost/api/cron/prune-notifications'))).status).toBe(503)
    vi.stubEnv('CRON_SECRET', 'benar')
    expect((await cron(new NextRequest('http://localhost/api/cron/prune-notifications', { headers: { authorization: 'Bearer salah' } }))).status).toBe(401)
    expect(state.dbTouched).toBe(false)
  })

  it('pembanding secret', () => {
    expect(checkSharedSecret(undefined, 'a')).toBe(503)
    expect(checkSharedSecret('a', null)).toBe(401)
    expect(checkSharedSecret('a', 'a')).toBeNull()
  })

  it.each(['', 'fallback-change-in-production-32ch'])('JWT_SECRET "%s" ditolak', value => {
    vi.stubEnv('JWT_SECRET', value)
    expect(() => getJwtSecret()).toThrow()
  })
})

it('foto tersimpan hanya data URL kecil', () => {
  expect(checkImageDataUrl('data:image/jpeg;base64,AAAA')).toBeNull()
  expect(checkImageDataUrl('https://contoh.invalid/a.jpg')).not.toBeNull()
  expect(checkImageDataUrl('data:image/svg+xml;base64,AAAA')).not.toBeNull()
  expect(checkImageDataUrl('data:image/png;base64,' + 'A'.repeat(MAX_IMAGE_BYTES * 2))).not.toBeNull()
  expect(checkBase64Image('AAAA', 'image/avif')).not.toBeNull()
})

it('slot yang dikembalikan tidak dihitung', () => {
  const limit = createKeyedLimit({ max: 1, windowMs: 1000 })
  expect(limit('a')).toBe(true)
  expect(limit('a')).toBe(false)
  limit.release('a')
  expect(limit('a')).toBe(true)
})
