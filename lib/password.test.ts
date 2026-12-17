import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { hashPassword, isLegacyHash, verifyPassword, wrapLegacyHash } from '@/lib/password.mjs'

const legacy = (pwd: string) => createHash('sha256').update(pwd).digest('hex')

describe('password', () => {
  it('password yang sama menghasilkan hash berbeda, keduanya tetap cocok', async () => {
    const [a, b] = await Promise.all([hashPassword('rahasia1'), hashPassword('rahasia1')])
    expect(a).not.toBe(b)
    expect(isLegacyHash(a)).toBe(false)
    expect(await verifyPassword('rahasia1', a)).toBe(true)
    expect(await verifyPassword('rahasia1', b)).toBe(true)
    expect(await verifyPassword('rahasia2', a)).toBe(false)
  })

  it('hash format lama masih bisa dipakai login', async () => {
    expect(isLegacyHash(legacy('rahasia1'))).toBe(true)
    expect(await verifyPassword('rahasia1', legacy('rahasia1'))).toBe(true)
    expect(await verifyPassword('rahasia2', legacy('rahasia1'))).toBe(false)
  })

  it('hash lama yang dibungkus skrip cocok dengan password aslinya, bukan dengan isi hash-nya', async () => {
    const wrapped = await wrapLegacyHash(legacy('rahasia1'))
    expect(await verifyPassword('rahasia1', wrapped)).toBe(true)
    expect(await verifyPassword('rahasia2', wrapped)).toBe(false)
    expect(await verifyPassword(legacy('rahasia1'), wrapped)).toBe(false)
  })

  it('tidak membungkus dua kali', async () => {
    await expect(wrapLegacyHash(await hashPassword('rahasia1'))).rejects.toThrow()
  })

  it('parameter dibaca dari hash, jadi hash dengan biaya lain tetap terbaca', async () => {
    const { scryptSync } = await import('node:crypto')
    const salt = Buffer.from('0123456789abcdef')
    const key = scryptSync(legacy('rahasia1'), salt, 32, { N: 1024, r: 8, p: 1 })
    const stored = ['scrypt', 1024, 8, 1, salt.toString('base64url'), key.toString('base64url')].join('$')
    expect(await verifyPassword('rahasia1', stored)).toBe(true)
    expect(await verifyPassword('rahasia2', stored)).toBe(false)
  })

  it('nilai kosong atau rusak selalu ditolak', async () => {
    const good = await hashPassword('rahasia1')
    for (const bad of ['', null, undefined, 'hash', 'scrypt$32768$8$3$$', good.slice(0, -20)]) {
      expect(await verifyPassword('rahasia1', bad)).toBe(false)
    }
  })

  it('banyak verifikasi bersamaan semuanya selesai', async () => {
    const h = await hashPassword('rahasia1')
    const res = await Promise.all(Array.from({ length: 8 }, (_, i) => verifyPassword(i % 2 ? 'rahasia1' : 'salah', h)))
    expect(res).toEqual([false, true, false, true, false, true, false, true])
  })
})
