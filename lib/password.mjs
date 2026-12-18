// Penyimpanan password user. File .mjs supaya dipakai bersama oleh app dan scripts/upgrade-password-hash.mjs.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

// Parameter disimpan di dalam setiap hash, jadi boleh dinaikkan nanti tanpa mematikan hash lama.
const N = 32768
const R = 8
const P = 3
const KEY_LEN = 32
const MAX_MEM = 128 * 1024 * 1024

const LEGACY_RE = /^[0-9a-f]{64}$/

// scrypt berjalan di thread pool Node (4 thread) yang juga dipakai DNS dan baca file. Dibatasi 2 sekaligus
// supaya banjir percobaan login tidak ikut menghentikan request lain.
const MAX_PARALLEL = 2
let running = 0
/** @type {(() => void)[]} */
const waiting = []

/**
 * @param {string} input
 * @param {Buffer} salt
 * @param {number} n
 * @param {number} r
 * @param {number} p
 * @param {number} keyLen
 * @returns {Promise<Buffer>}
 */
async function derive(input, salt, n, r, p, keyLen) {
  if (running >= MAX_PARALLEL) await new Promise(res => waiting.push(() => res(undefined)))
  else running++
  try {
    return await new Promise((res, rej) =>
      scrypt(input, salt, keyLen, { N: n, r, p, maxmem: MAX_MEM }, (e, key) => (e ? rej(e) : res(key))))
  } finally {
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}

/** @param {string} password */
const sha256 = password => createHash('sha256').update(String(password)).digest('hex')

/** @param {string | null | undefined} stored */
export const isLegacyHash = stored => LEGACY_RE.test(stored ?? '')

/**
 * Bungkus hash format lama dengan scrypt tanpa perlu tahu password aslinya.
 * Format hasil: scrypt$N$r$p$salt$hash (salt dan hash base64url).
 * @param {string} legacyHash
 */
export async function wrapLegacyHash(legacyHash) {
  if (!isLegacyHash(legacyHash)) throw new Error('Bukan hash format lama')
  const salt = randomBytes(16)
  const key = await derive(legacyHash, salt, N, R, P, KEY_LEN)
  return ['scrypt', N, R, P, salt.toString('base64url'), key.toString('base64url')].join('$')
}

/** @param {string} password */
export const hashPassword = password => wrapLegacyHash(sha256(password))

/**
 * @param {string} password
 * @param {string | null | undefined} stored
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(password, stored) {
  if (!stored) return false
  const input = sha256(password)
  if (isLegacyHash(stored)) return timingSafeEqual(Buffer.from(input), Buffer.from(stored))

  const [scheme, n, r, p, salt, hash] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64url')
  // Hash yang terpotong tidak boleh menjadi pembanding yang gampang cocok.
  if (expected.length < KEY_LEN) return false
  const actual = await derive(input, Buffer.from(salt, 'base64url'), Number(n), Number(r), Number(p), expected.length)
  return timingSafeEqual(actual, expected)
}
