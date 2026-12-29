import { db } from '@/lib/db'
import { adminConfig, maintenanceConfig } from '@/drizzle/schema'
import { createHash, timingSafeEqual } from 'node:crypto'
import { hashPassword, verifyPassword } from '@/lib/password.mjs'
import { createKeyedLimit } from '@/lib/rateLimiter'
import { clientIp } from '@/lib/requestIp'
import { verifyToken, ADMIN_SESSION_SINCE_KEY } from '@/lib/auth'
import { eq } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { err } from '@/lib/utils'

// Format hash lama: SHA-256 dengan salt tetap. Hanya untuk dibaca, lalu diganti scrypt saat login berhasil.
const legacyHash = (pwd: string) => createHash('sha256').update('nutrilog_admin_2024' + pwd).digest('hex')
const sameText = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export async function getCfg(key: string): Promise<string | null> {
  const r = await db.select().from(adminConfig).where(eq(adminConfig.key, key)).limit(1)
  return r[0]?.value ?? null
}

export async function setCfg(key: string, value: string) {
  await db.insert(adminConfig).values({ key, value })
    .onConflictDoUpdate({ target: adminConfig.key, set: { value, updatedAt: new Date() } })
}

export async function verifyAdminPwd(pwd: string): Promise<boolean> {
  const stored = await getCfg('admin_password_hash')
  if (!stored) {
    // Tanpa password bawaan: kalau env juga kosong, login admin ditolak.
    const fallback = process.env.ADMIN_DEFAULT_PASSWORD
    return !!fallback && sameText(legacyHash(pwd), legacyHash(fallback))
  }
  if (!/^[0-9a-f]{64}$/.test(stored)) return verifyPassword(pwd, stored)
  if (!sameText(legacyHash(pwd), stored)) return false
  try { await setCfg('admin_password_hash', await hashPassword(pwd)) }
  catch (e) { console.error('[admin] gagal memperbarui hash password', e) }
  return true
}

const QUARTER_HOUR = 15 * 60 * 1000
const failuresByIp = createKeyedLimit({ max: 5, windowMs: QUARTER_HOUR })
const failuresTotal = createKeyedLimit({ max: 20, windowMs: 60 * 60 * 1000 })

/** Semua cek password admin lewat sini supaya percobaan salah dibatasi. Null = benar. */
export async function checkAdminPassword(pwd: string, req: NextRequest): Promise<Response | null> {
  const ip = clientIp(req)
  const tooMany = () => err('Terlalu banyak percobaan password admin. Coba lagi nanti.', 429)
  if (!failuresByIp(ip)) return tooMany()
  if (!failuresTotal('all')) { failuresByIp.release(ip); return tooMany() }
  if (!(await verifyAdminPwd(pwd))) return err('Password admin salah', 401)
  failuresByIp.release(ip)
  failuresTotal.release('all')
  return null
}

/**
 * Re-authentication gate for sensitive admin actions (Pengaturan). Returns an
 * error Response when the password is missing (400), wrong (401), or tried too
 * often (429), or null when it checks out. Call it before writing anything.
 */
export async function assertAdminPassword(pwd: unknown, req: NextRequest): Promise<Response | null> {
  if (typeof pwd !== 'string' || !pwd) return err('Password admin diperlukan')
  return checkAdminPassword(pwd, req)
}

export async function setAdminPwd(pwd: string) {
  await setCfg('admin_password_hash', await hashPassword(pwd))
  await setCfg(ADMIN_SESSION_SINCE_KEY, String(Date.now()))
}

export async function getGlobalLimit(): Promise<number> {
  const v = await getCfg('default_daily_limit')
  const n = parseInt(v ?? '5', 10)
  return isNaN(n) ? 5 : n
}

export async function getMaintenance() {
  const r = await db.select().from(maintenanceConfig).limit(1)
  return {
    enabled:     r[0]?.enabled     ?? false,
    title:       r[0]?.title       ?? 'Gizku sedang dirawat',
    description: r[0]?.description ?? 'Kami sedang melakukan peningkatan sistem.',
  }
}

/**
 * Middleware guard untuk API route admin.
 * Membaca cookie `nl_admin_token` dan memverifikasi menggunakan JWT.
 *
 * Kembalikan NextResponse 401 jika tidak terautentikasi,
 * atau null jika lolos.
 *
 * Contoh pemakaian di route handler:
 *   const authError = await requireAdmin(req)
 *   if (authError) return authError
 */
export async function requireAdmin(
  req: NextRequest,
): Promise<NextResponse | null> {
  // Coba dari cookie request langsung (App Router API route)
  const tokenFromReq = req.cookies.get('nl_admin_token')?.value

  // Fallback: cookies() dari next/headers (Server Component / Route Handler)
  let token = tokenFromReq
  if (!token) {
    try {
      const cookieStore = await cookies()
      token = cookieStore.get('nl_admin_token')?.value
    } catch {
      // cookies() tidak tersedia di konteks ini — abaikan
    }
  }

  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!(await isAdminToken(token))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  return null
}

async function isAdminToken(token: string) {
  try {
    return (await verifyToken(token)).role === 'admin'
  } catch {
    return false
  }
}

/**
 * True when the current request carries a valid admin JWT cookie. For Server
 * Components (e.g. the landing page's draft-preview mode) where there's no
 * NextRequest to hand to requireAdmin().
 */
export async function hasAdminCookie(): Promise<boolean> {
  try {
    const token = (await cookies()).get('nl_admin_token')?.value
    return !!token && await isAdminToken(token)
  } catch {
    return false
  }
}
