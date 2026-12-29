/** Backoffice API Goals & Tracker: config (wajib password admin untuk menyimpan), progres, export waitlist. */
import { endActiveApprovalOrders } from '@/lib/premiumApproval.server'
import { NextRequest } from 'next/server'
import { requireAdmin, assertAdminPassword } from '@/lib/admin'
import { getGoalsConfig, saveGoalsConfig } from '@/lib/goalsConfig.server'
import { mergeGoalsConfig, validateGoalsConfig } from '@/lib/goalsConfig'
import { getGoalsAdminStats, getWaitlist } from '@/lib/goalsStats.server'
import { waitlistCsv } from '@/lib/goalsCsv'
import { ok, err, setCors } from '@/lib/utils'
import { db } from '@/lib/db'
import { users } from '@/drizzle/schema'
import { eq } from 'drizzle-orm'
import { resolvePremiumUntil } from '@/lib/premiumGrant'

export const dynamic = 'force-dynamic'

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

export async function GET(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError
  const action = req.nextUrl.searchParams.get('action') || 'overview'

  if (action === 'overview') {
    const [config, stats] = await Promise.all([getGoalsConfig(), getGoalsAdminStats()])
    return ok({ config, stats })
  }

  if (action === 'export_waitlist') {
    const csv = waitlistCsv(await getWaitlist())
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="waitlist-premium.csv"',
      },
    })
  }

  return err('Action tidak dikenal')
}

export async function POST(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError
  const action = req.nextUrl.searchParams.get('action')

  if (action === 'update_config') {
    const body = await req.json().catch(() => null)
    const pwdError = await assertAdminPassword(body?.adminPassword, req)
    if (pwdError) return pwdError
    const patch = body?.patch
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return err('Data tidak valid')
    // Tiap kartu menyimpan sub-objek utuhnya; kunci top-level lain tetap dari config tersimpan.
    const current = await getGoalsConfig()
    // `premiumSale` digabung per kunci (kartu Goals hanya mengirim copy; sisanya diatur di /admin/premium).
    const premiumSale = patch.premiumSale && typeof patch.premiumSale === 'object' ? { ...current.premiumSale, ...patch.premiumSale } : current.premiumSale
    const next = mergeGoalsConfig({ ...current, ...patch, premiumSale })
    const msg = validateGoalsConfig(next)
    if (msg) return err(msg)
    await saveGoalsConfig(next)
    return ok({ config: next })
  }

  // Beri/cabut Premium satu user (QA & beta sebelum pembelian dibuka). Wajib password admin.
  if (action === 'set_premium') {
    const body = await req.json().catch(() => null)
    const pwdError = await assertAdminPassword(body?.adminPassword, req)
    if (pwdError) return pwdError
    const userId = body?.userId
    if (typeof userId !== 'string' || !userId) return err('User tidak valid')
    const days = body?.days === null || body?.days === undefined ? null : Number(body.days)
    const r = resolvePremiumUntil({ days })
    if ('error' in r) return err(r.error)
    const [row] = await db.update(users).set({ premiumUntil: r.until, updatedAt: new Date() })
      .where(eq(users.id, userId)).returning({ premiumUntil: users.premiumUntil })
    if (!row) return err('User tidak ditemukan', 404)
    // Cabut Premium: paket persetujuan (Trial) yang masih berjalan ikut berakhir.
    if (r.until === null) await endActiveApprovalOrders(userId)
    return ok({ premiumUntil: row.premiumUntil })
  }

  return err('Action tidak dikenal')
}
