import { timingSafeEqual } from 'node:crypto'

/** Secret kosong = endpoint tertutup (503), bukan terbuka. Null = lolos. */
export function checkSharedSecret(expected: string | undefined, given: string | null): 503 | 401 | null {
  if (!expected) return 503
  const a = Buffer.from(given ?? ''), b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b) ? null : 401
}
