import { db } from '@/lib/db'
import { adminConfig, maintenanceConfig } from '@/drizzle/schema'
import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { err } from '@/lib/utils'

const SALT = 'nutrilog_admin_2024'

const hashAdminPwd = (pwd: string) => createHash('sha256').update(SALT + pwd).digest('hex')

export async function getCfg(key: string): Promise<string | null> {
  const r = await db.select().from(adminConfig).where(eq(adminConfig.key, key)).limit(1)
  return r[0]?.value ?? null
}

export async function setCfg(key: string, value: string) {
  await db.insert(adminConfig).values({ key, value })
    .onConflictDoUpdate({ target: adminConfig.key, set: { value, updatedAt: new Date() } })
}

export async function verifyAdminPwd(pwd: string): Promise<boolean> {
  const stored  = await getCfg('admin_password_hash')
  const hash    = hashAdminPwd(pwd)
  if (!stored || stored === '') {
    const defHash = hashAdminPwd(process.env.ADMIN_DEFAULT_PASSWORD || 'Admin1234!')
    return hash === defHash
  }
  return hash === stored
}

/**
 * Re-authentication gate for sensitive admin actions (Pengaturan). Returns an
 * error Response when the password is missing (400) or wrong (401), or null
 * when it checks out. Call it before writing anything.
 */
export async function assertAdminPassword(pwd: unknown): Promise<Response | null> {
  if (typeof pwd !== 'string' || !pwd) return err('Password admin diperlukan')
  if (!(await verifyAdminPwd(pwd))) return err('Password admin salah', 401)
  return null
}

export async function setAdminPwd(pwd: string) {
  await setCfg('admin_password_hash', hashAdminPwd(pwd))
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
    title:       r[0]?.title       ?? 'NutriLog sedang dalam perbaikan',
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

  // Verifikasi token menggunakan JWT
  try {
    const { jwtVerify } = await import('jose')
    const secret = new TextEncoder().encode(
      process.env.JWT_SECRET || 'fallback-change-in-production-32ch'
    )
    const { payload } = await jwtVerify(token, secret)
    if (payload.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  return null
}

/**
 * True when the current request carries a valid admin JWT cookie. For Server
 * Components (e.g. the landing page's draft-preview mode) where there's no
 * NextRequest to hand to requireAdmin().
 */
export async function hasAdminCookie(): Promise<boolean> {
  try {
    const token = (await cookies()).get('nl_admin_token')?.value
    if (!token) return false
    const { jwtVerify } = await import('jose')
    const secret = new TextEncoder().encode(process.env.JWT_SECRET || 'fallback-change-in-production-32ch')
    const { payload } = await jwtVerify(token, secret)
    return payload.role === 'admin'
  } catch {
    return false
  }
}
