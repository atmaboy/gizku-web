/**
 * Backoffice Permintaan Paket (paket persetujuan admin, mis. Trial).
 *   GET  ?status=requested|paid|declined|all&plan=&q=     daftar + jumlah per status + ringkasan
 *   POST ?action=approve {ids, days?}                     setujui (notifikasi push + inbox + email)
 *   POST ?action=decline {ids}                            tolak (tanpa notifikasi)
 *   POST ?action=end {id}                                 akhiri paket yang sedang berjalan
 */
import { NextRequest } from 'next/server'
import { decodeJwt } from 'jose'
import { db } from '@/lib/db'
import { meals, premiumOrders, reports, users } from '@/drizzle/schema'
import { and, count, desc, eq, gt, gte, ilike, inArray, isNull, or, sql } from 'drizzle-orm'
import { requireAdmin } from '@/lib/admin'
import { getGoalsConfig } from '@/lib/goalsConfig.server'
import { approveOrders, declineOrders, endApprovalOrder } from '@/lib/premiumApproval.server'
import { ok, err, setCors } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

const STATUSES = ['requested', 'paid', 'declined', 'all'] as const
type StatusFilter = typeof STATUSES[number]
const DAY = 86_400_000

function adminName(req: NextRequest) {
  try { return String(decodeJwt(req.cookies.get('nl_admin_token')?.value ?? '').username ?? 'admin') } catch { return 'admin' }
}

export async function GET(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError
  const sp = req.nextUrl.searchParams
  const status = (STATUSES as readonly string[]).includes(sp.get('status') ?? '') ? sp.get('status') as StatusFilter : 'requested'
  const plan = sp.get('plan') || ''
  const q = (sp.get('q') || '').trim()

  const base = [eq(premiumOrders.planKind, 'approval')]
  if (plan) base.push(eq(premiumOrders.planKey, plan))
  const search = q ? or(ilike(users.username, `%${q}%`), ilike(users.email, `%${q}%`)) : undefined
  const where = and(...base, ...(status === 'all' ? [] : [eq(premiumOrders.status, status)]), ...(search ? [search] : []))

  const rows = await db.select({
    id: premiumOrders.id, orderNo: premiumOrders.orderNo, userId: premiumOrders.userId, username: users.username, email: users.email,
    planKey: premiumOrders.planKey, status: premiumOrders.status, durationDays: premiumOrders.durationDays, source: premiumOrders.source,
    createdAt: premiumOrders.createdAt, decidedAt: premiumOrders.decidedAt, decidedBy: premiumOrders.decidedBy,
    periodStart: premiumOrders.periodStart, periodEnd: premiumOrders.periodEnd,
  }).from(premiumOrders).innerJoin(users, eq(users.id, premiumOrders.userId)).where(where)
    .orderBy(desc(premiumOrders.createdAt)).limit(200)

  const countRows = await db.select({ status: premiumOrders.status, n: count() }).from(premiumOrders)
    .innerJoin(users, eq(users.id, premiumOrders.userId)).where(and(...base, ...(search ? [search] : []))).groupBy(premiumOrders.status)
  const counts = { requested: 0, paid: 0, declined: 0, all: 0 }
  for (const c of countRows) {
    counts.all += Number(c.n)
    if (c.status === 'requested' || c.status === 'paid' || c.status === 'declined') counts[c.status] += Number(c.n)
  }

  // Aktivitas 30 hari per user: jumlah analisa + hari aktif (WIB).
  const userIds = [...new Set(rows.map(r => r.userId))]
  const since = new Date(Date.now() - 30 * DAY)
  const activity = userIds.length ? await db.select({
    userId: meals.userId, n: count(),
    days: sql<number>`count(distinct (${meals.loggedAt} at time zone 'Asia/Jakarta')::date)`,
  }).from(meals).where(and(inArray(meals.userId, userIds), gte(meals.loggedAt, since), isNull(meals.deletedAt))).groupBy(meals.userId) : []
  const actMap = new Map(activity.map(a => [a.userId, { meals: Number(a.n), days: Number(a.days) }]))

  // Rating feedback terakhir per pesanan.
  const orderIds = rows.map(r => r.id)
  const fb = orderIds.length ? await db.select({ orderId: sql<string>`${reports.meta}->>'orderId'`, rating: reports.rating, createdAt: reports.createdAt })
    .from(reports).where(and(eq(reports.kind, 'plan_feedback'), inArray(sql`${reports.meta}->>'orderId'`, orderIds))).orderBy(desc(reports.createdAt)) : []
  const fbMap = new Map<string, { rating: number | null; count: number }>()
  for (const f of fb) {
    const cur = fbMap.get(f.orderId)
    if (cur) cur.count++
    else fbMap.set(f.orderId, { rating: f.rating, count: 1 })
  }

  const cfg = await getGoalsConfig()
  const approvalPlans = cfg.premiumSale.plans.filter(p => p.kind === 'approval')
  const now = new Date()
  const [[active], [fb30]] = await Promise.all([
    db.select({ n: count() }).from(premiumOrders).where(and(eq(premiumOrders.planKind, 'approval'), eq(premiumOrders.status, 'paid'), gt(premiumOrders.periodEnd, now))),
    db.select({ n: count(), avg: sql<number | null>`avg(${reports.rating})` }).from(reports).where(and(eq(reports.kind, 'plan_feedback'), gte(reports.createdAt, since))),
  ])

  return ok({
    rows: rows.map(r => {
      const cooldown = approvalPlans.find(p => p.key === r.planKey)?.approval?.cooldownDays ?? 30
      return {
        ...r,
        activity: actMap.get(r.userId) ?? { meals: 0, days: 0 },
        feedback: fbMap.get(r.id) ?? null,
        retryAfter: r.status === 'declined' && r.decidedAt ? new Date(r.decidedAt.getTime() + cooldown * DAY).toISOString() : null,
        daysLeft: r.status === 'paid' && r.periodEnd ? Math.max(0, Math.ceil((r.periodEnd.getTime() - now.getTime()) / DAY)) : null,
      }
    }),
    counts,
    summary: { requested: counts.requested, active: Number(active.n), feedback30: Number(fb30.n), avgRating30: fb30.avg === null ? null : Number(fb30.avg) },
    plans: approvalPlans,
  })
}

export async function POST(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError
  const action = req.nextUrl.searchParams.get('action')
  const body = await req.json().catch(() => null)
  const admin = adminName(req)
  const ids = Array.isArray(body?.ids) ? body.ids.filter((x: unknown): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 200) : []

  if (action === 'approve') {
    if (!ids.length) return err('Pilih minimal satu permintaan')
    const days = body?.days === undefined || body?.days === null ? null : Number(body.days)
    if (days !== null && (!Number.isInteger(days) || days < 1 || days > 365)) return err('Durasi harus bilangan bulat 1–365 hari')
    const results = await approveOrders(ids, days, admin, await getGoalsConfig())
    return ok({ results })
  }
  if (action === 'decline') {
    if (!ids.length) return err('Pilih minimal satu permintaan')
    return ok({ declined: await declineOrders(ids, admin) })
  }
  if (action === 'end') {
    const id = typeof body?.id === 'string' ? body.id : ''
    if (!/^[0-9a-f-]{36}$/i.test(id)) return err('Paket tidak ditemukan', 404)
    return (await endApprovalOrder(id, admin)) ? ok({ ok: true }) : err('Paket tidak ditemukan atau sudah berakhir', 404)
  }
  return err('Action tidak dikenal')
}
