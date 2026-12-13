/** Lapisan database paket persetujuan admin (Trial) + feedback paket. Aturan murni di lib/premiumApproval.ts. */
import { db } from '@/lib/db'
import { premiumInterestEvents, premiumOrders, reports, users } from '@/drizzle/schema'
import { and, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm'
import type { GoalsConfig } from '@/lib/goalsConfig'
import type { SalePlan } from '@/lib/premiumSale'
import { canRequest, dayOfPeriod, decideApprove, feedbackStage, type FeedbackStage, type RequestState } from '@/lib/premiumApproval'
import { nextOrderNo, planNameOf } from '@/lib/premium.server'
import { notifyApproved } from '@/lib/premiumNotify.server'
import type { PremiumOrder } from '@/lib/payments/types'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
const isUniqueViolation = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: string }).code === '23505'

/** User sedang Premium dari paket BERBAYAR (pesanan paid kind paid yang belum berakhir). */
export async function hasActivePaidPlan(userId: string, q: Pick<Tx, 'select'> = db): Promise<boolean> {
  const [row] = await q.select({ id: premiumOrders.id }).from(premiumOrders).where(and(
    eq(premiumOrders.userId, userId), eq(premiumOrders.status, 'paid'), eq(premiumOrders.planKind, 'paid'), gt(premiumOrders.periodEnd, new Date()),
  )).limit(1)
  return !!row
}

export type RequestView = { state: 'available' | 'requested' | 'declined' | 'used'; retryAfter: string | null }

/** Status kartu paket persetujuan untuk satu user (dipakai GET ?action=plans). */
export async function requestStates(userId: string, plans: SalePlan[], now = new Date()): Promise<Map<string, RequestView>> {
  const keys = plans.filter(p => p.kind === 'approval').map(p => p.key)
  const out = new Map<string, RequestView>()
  if (!keys.length) return out
  const rows = await db.select({ planKey: premiumOrders.planKey, status: premiumOrders.status, decidedAt: premiumOrders.decidedAt, createdAt: premiumOrders.createdAt })
    .from(premiumOrders).where(and(eq(premiumOrders.userId, userId), eq(premiumOrders.planKind, 'approval'), inArray(premiumOrders.planKey, keys)))
  for (const p of plans) {
    if (p.kind !== 'approval') continue
    const r = canRequest(p, rows.filter(x => x.planKey === p.key), now)
    out.set(p.key, {
      state: ({ ok: 'available', pending: 'requested', cooldown: 'declined', used: 'used', inactive: 'used' } as Record<RequestState, RequestView['state']>)[r.state],
      retryAfter: r.retryAfter ? r.retryAfter.toISOString() : null,
    })
  }
  return out
}

export type CreateRequestResult =
  | { ok: true; order: PremiumOrder }
  | { ok: false; code: 'cooldown' | 'used' | 'inactive' | 'already_premium'; retryAfter?: Date | null }

/** POST ?action=request: satu permintaan `requested` per user per paket; permintaan yang sudah ada dikembalikan apa adanya. */
export async function createApprovalRequest(userId: string, plan: SalePlan, source: string | null): Promise<CreateRequestResult> {
  const now = new Date()
  const rows = await db.select().from(premiumOrders).where(and(eq(premiumOrders.userId, userId), eq(premiumOrders.planKey, plan.key), eq(premiumOrders.planKind, 'approval')))
  const existing = rows.find(r => r.status === 'requested')
  if (existing) return { ok: true, order: existing }
  const c = canRequest(plan, rows, now)
  if (c.state !== 'ok') return { ok: false, code: c.state === 'pending' ? 'used' : c.state, retryAfter: c.retryAfter }
  if (await hasActivePaidPlan(userId)) return { ok: false, code: 'already_premium' }
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await db.insert(premiumOrders).values({
        orderNo: await nextOrderNo(now, attempt), userId, planKey: plan.key, planKind: 'approval', months: 0, durationDays: plan.duration.value,
        priceIdr: 0, feeIdr: 0, totalIdr: 0, status: 'requested', provider: 'approval', source, expiresAt: null,
      }).returning()
      await db.insert(premiumInterestEvents).values({ userId, event: 'plan_request', source }).catch(() => {})
      return { ok: true, order: row }
    } catch (e) {
      if (!isUniqueViolation(e) || attempt === 4) throw e
      // Dua request bersamaan: indeks unik `requested` menang, kembalikan yang sudah ada.
      const [dup] = await db.select().from(premiumOrders).where(and(eq(premiumOrders.userId, userId), eq(premiumOrders.planKey, plan.key), eq(premiumOrders.status, 'requested'))).limit(1)
      if (dup) return { ok: true, order: dup }
    }
  }
  throw new Error('Gagal membuat permintaan paket')
}

export type ApproveResult = { id: string; ok: boolean; error?: string; username?: string; days?: number; periodEnd?: string }

/** Setujui satu per satu (transaksi per pesanan, kunci baris pesanan dan user). Notifikasi dikirim setelah commit. */
export async function approveOrders(ids: string[], daysOverride: number | null, admin: string, cfg: GoalsConfig): Promise<ApproveResult[]> {
  const out: ApproveResult[] = []
  for (const id of ids) {
    try {
      const r = await db.transaction(async tx => {
        const [o] = await tx.select().from(premiumOrders).where(and(eq(premiumOrders.id, id), eq(premiumOrders.planKind, 'approval'))).for('update')
        if (!o) return { ok: false as const, error: 'Permintaan tidak ditemukan' }
        const [u] = await tx.select({ premiumUntil: users.premiumUntil, username: users.username }).from(users).where(eq(users.id, o.userId)).for('update')
        const days = daysOverride ?? o.durationDays ?? 14
        const now = new Date()
        const d = decideApprove(o, days, u?.premiumUntil ?? null, await hasActivePaidPlan(o.userId, tx), now)
        if (d.kind === 'noop') return { ok: false as const, error: 'Permintaan sudah diproses' }
        if (d.kind === 'reject') return { ok: false as const, error: d.reason === 'already_premium' ? 'User sedang Premium dari paket berbayar' : 'Durasi harus 1–365 hari' }
        await tx.update(premiumOrders).set({
          status: 'paid', paidAt: now, periodStart: d.periodStart, periodEnd: d.periodEnd, durationDays: d.days,
          decidedAt: now, decidedBy: admin, failureReason: null, updatedAt: now,
        }).where(eq(premiumOrders.id, o.id))
        await tx.update(users).set({ premiumUntil: d.periodEnd, updatedAt: now }).where(eq(users.id, o.userId))
        return { ok: true as const, order: o, username: u?.username ?? '', days: d.days, end: d.periodEnd }
      })
      if (!r.ok) { out.push({ id, ok: false, error: r.error }); continue }
      const plan = cfg.premiumSale.plans.find(p => p.key === r.order.planKey)
      const planName = planNameOf(r.order.planKey, 'approval') ?? r.order.planKey
      await notifyApproved({
        userId: r.order.userId, planName: `${planName} ${r.days} hari`, until: r.end, quota: cfg.premiumSale.premiumDailyQuota,
        notify: plan?.approval?.notify ?? { push: true, email: true },
      })
      out.push({ id, ok: true, username: r.username, days: r.days, periodEnd: r.end.toISOString() })
    } catch (e) {
      console.error('[premium] gagal menyetujui', id, e)
      out.push({ id, ok: false, error: 'Gagal menyimpan' })
    }
  }
  return out
}

export async function declineOrders(ids: string[], admin: string) {
  const now = new Date()
  const rows = await db.update(premiumOrders).set({ status: 'declined', decidedAt: now, decidedBy: admin, updatedAt: now })
    .where(and(inArray(premiumOrders.id, ids), eq(premiumOrders.planKind, 'approval'), eq(premiumOrders.status, 'requested')))
    .returning({ id: premiumOrders.id })
  return rows.map(r => r.id)
}

/** Akhiri paket persetujuan yang sedang berjalan: period_end = sekarang; premium_until ikut berakhir kalau tidak ada paket berbayar setelahnya. */
export async function endApprovalOrder(id: string, admin: string): Promise<boolean> {
  return db.transaction(async tx => {
    const [o] = await tx.select().from(premiumOrders).where(and(eq(premiumOrders.id, id), eq(premiumOrders.planKind, 'approval'), eq(premiumOrders.status, 'paid'))).for('update')
    if (!o) return false
    const now = new Date()
    await tx.update(premiumOrders).set({ periodEnd: now, decidedBy: admin, updatedAt: now }).where(eq(premiumOrders.id, o.id))
    const [later] = await tx.select({ end: premiumOrders.periodEnd }).from(premiumOrders).where(and(
      eq(premiumOrders.userId, o.userId), eq(premiumOrders.status, 'paid'), eq(premiumOrders.planKind, 'paid'), gt(premiumOrders.periodEnd, now),
    )).orderBy(desc(premiumOrders.periodEnd)).limit(1)
    await tx.update(users).set({ premiumUntil: later?.end ?? now, updatedAt: now }).where(eq(users.id, o.userId))
    return true
  })
}

/** Dipanggil saat Cabut Premium manual: paket persetujuan yang masih berjalan dianggap berakhir. */
export async function endActiveApprovalOrders(userId: string) {
  const now = new Date()
  await db.update(premiumOrders).set({ periodEnd: now, updatedAt: now }).where(and(
    eq(premiumOrders.userId, userId), eq(premiumOrders.planKind, 'approval'), eq(premiumOrders.status, 'paid'), gt(premiumOrders.periodEnd, now),
  )).catch(e => console.error('[premium] gagal mengakhiri paket persetujuan', e))
}

/** Pesanan persetujuan yang sedang berjalan (terbaru) untuk user. */
async function activeApprovalOrder(userId: string) {
  const now = new Date()
  const [o] = await db.select().from(premiumOrders).where(and(
    eq(premiumOrders.userId, userId), eq(premiumOrders.planKind, 'approval'), eq(premiumOrders.status, 'paid'), gt(premiumOrders.periodEnd, now),
  )).orderBy(desc(premiumOrders.periodStart)).limit(1)
  return o ?? null
}

export type FeedbackPrompt = { stage: FeedbackStage; orderId: string; planKey: string; planName: string; periodEnd: string; dayOf: number; days: number; daysLeft: number }

export async function feedbackPrompt(userId: string, cfg: GoalsConfig, now = new Date()): Promise<FeedbackPrompt | null> {
  const o = await activeApprovalOrder(userId)
  if (!o?.periodStart || !o.periodEnd) return null
  const plan = cfg.premiumSale.plans.find(p => p.key === o.planKey)
  if (!plan?.approval) return null
  const stage = feedbackStage(o, plan.approval.feedback, now)
  if (!stage) return null
  const d = dayOfPeriod(o.periodStart, o.periodEnd, now)
  return { stage, orderId: o.id, planKey: o.planKey, planName: planNameOf(o.planKey, 'approval') ?? o.planKey, periodEnd: o.periodEnd.toISOString(), ...d }
}

/** Info tombol "Beri masukan" di Status Premium (paket persetujuan berjalan dengan feedback aktif). */
export async function manualFeedbackInfo(userId: string, cfg: GoalsConfig) {
  const o = await activeApprovalOrder(userId)
  const plan = o ? cfg.premiumSale.plans.find(p => p.key === o.planKey) : null
  if (!o || !plan?.approval?.feedback.enabled) return null
  return { orderId: o.id, planKey: o.planKey, planName: planNameOf(o.planKey, 'approval') ?? o.planKey }
}

/** Sheet "Premium aktif" (sekali per pesanan persetujuan yang disetujui). */
export async function welcomeInfo(userId: string) {
  const o = await activeApprovalOrder(userId)
  if (!o || o.welcomeSeenAt || !o.periodEnd) return null
  return { orderId: o.id, planKey: o.planKey, planName: planNameOf(o.planKey, 'approval') ?? o.planKey, durationDays: o.durationDays, periodEnd: o.periodEnd.toISOString() }
}

export async function markWelcomeSeen(userId: string, orderId: string) {
  await db.update(premiumOrders).set({ welcomeSeenAt: new Date() })
    .where(and(eq(premiumOrders.id, orderId), eq(premiumOrders.userId, userId), isNull(premiumOrders.welcomeSeenAt)))
}

export type FeedbackStageInput = FeedbackStage | 'manual'

export async function submitFeedback(input: {
  userId: string; username: string | null; orderId: string; stage: FeedbackStageInput; rating: number; comment: string
}): Promise<{ ok: true; reportId: string } | { ok: false; code: 'not_found' }> {
  const [o] = await db.select().from(premiumOrders).where(and(
    eq(premiumOrders.id, input.orderId), eq(premiumOrders.userId, input.userId), eq(premiumOrders.planKind, 'approval'), eq(premiumOrders.status, 'paid'),
  )).limit(1)
  if (!o) return { ok: false, code: 'not_found' }
  const planName = planNameOf(o.planKey, 'approval') ?? o.planKey
  const [r] = await db.insert(reports).values({
    userId: input.userId, username: input.username, message: input.comment.trim() || '(tanpa komentar)', status: 'open', source: 'app',
    kind: 'plan_feedback', rating: input.rating,
    meta: { orderId: o.id, planKey: o.planKey, planName, stage: input.stage, periodStart: o.periodStart?.toISOString() ?? null, periodEnd: o.periodEnd?.toISOString() ?? null, days: o.durationDays },
  }).returning({ id: reports.id })
  if (input.stage !== 'manual') await markFeedbackStage(input.userId, o.id, input.stage)
  return { ok: true, reportId: r.id }
}

/** Tandai tahap feedback selesai ("Nanti saja" juga). Tahap `end` sekaligus menutup `mid` yang belum muncul. */
export async function markFeedbackStage(userId: string, orderId: string, stage: FeedbackStage) {
  const now = new Date()
  const set = stage === 'mid'
    ? { feedbackMidAt: now }
    : { feedbackEndAt: now, feedbackMidAt: sql`coalesce(${premiumOrders.feedbackMidAt}, now())` }
  await db.update(premiumOrders).set(set).where(and(eq(premiumOrders.id, orderId), eq(premiumOrders.userId, userId)))
}
