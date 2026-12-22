import { SignJWT, jwtVerify, type JWTPayload } from 'jose'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users } from '@/drizzle/schema'

const USER_TOKEN_SECONDS = 7 * 24 * 60 * 60

const getSecret = () =>
  new TextEncoder().encode(process.env.JWT_SECRET || 'fallback-change-in-production-32ch')

export async function signUserToken(p: { userId: string; username: string }) {
  const now = Date.now()
  // issuedMs: `iat` hanya sampai detik, tidak cukup untuk membandingkan dengan waktu ganti password.
  return new SignJWT({ ...p, role: 'user', issuedMs: now })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(Math.floor(now / 1000))
    .setExpirationTime(Math.floor(now / 1000) + USER_TOKEN_SECONDS)
    .sign(getSecret())
}

export async function signAdminToken() {
  return new SignJWT({ role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('4h')
    .sign(getSecret())
}

/** Token yang terbit sebelum `issuedMs` ada tidak membawa waktu terbit sama sekali: hitung mundur dari `exp`. */
function issuedAtMs(payload: JWTPayload) {
  if (typeof payload.issuedMs === 'number') return payload.issuedMs
  return ((payload.exp ?? 0) - USER_TOKEN_SECONDS) * 1000
}

/**
 * Token user gugur kalau password diganti atau direset sesudah token terbit, atau akunnya nonaktif atau sudah
 * tidak ada.
 * Kalau database gagal dibaca, token diterima: semua pemanggil menjawab 401 untuk error apa pun, dan 401
 * membuat app logout. Gangguan sesaat tidak boleh mengeluarkan semua user.
 */
async function isRevoked(userId: string, payload: JWTPayload) {
  try {
    const [user] = await db.select({ isActive: users.isActive, passwordChangedAt: users.passwordChangedAt })
      .from(users).where(eq(users.id, userId)).limit(1)
    if (!user || !user.isActive) return true
    return !!user.passwordChangedAt && issuedAtMs(payload) < user.passwordChangedAt.getTime()
  } catch (e) {
    console.error('[auth] gagal memeriksa pencabutan token', e)
    return false
  }
}

export async function verifyToken(token: string) {
  const { payload } = await jwtVerify(token, getSecret())
  if (payload.role === 'user' && typeof payload.userId === 'string' && await isRevoked(payload.userId, payload))
    throw new Error('Token sudah dicabut')
  if (typeof payload.userId === 'string') {
    const { isDeletedAccount } = await import('@/lib/accountDeletion.server')
    if (await isDeletedAccount(payload.userId)) throw new Error('Akun sudah dihapus')
  }
  return payload as { userId?: string; username?: string; role: string }
}

export function extractToken(authHeader: string | null): string | null {
  return authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
}
