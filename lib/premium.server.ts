/** Lapisan database alur beli Premium. Aturan murni ada di lib/premiumSale.ts dan lib/premiumApply.ts. */
import { db } from '@/lib/db'
import { premiumOrders, users } from '@/drizzle/schema'
import { and, count, desc, eq, gte, lt, like, sql } from 'drizzle-orm'
import { wibDateISO } from '@/lib/utils'
import type { GoalsConfig } from '@/lib/goalsConfig'
import { hostOf, paymentReadiness, premiumPeriod, type Readiness } from '@/lib/premiumSale'
import { decideApply, type ApplyEvent, type OrderStatus } from '@/lib/premiumApply'
import { getAdapter } from '@/lib/payments'
import { isSandbox } from '@/lib/payments/sign'
import type { PremiumOrder } from '@/lib/payments/types'

export const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL || 'https://www.gizku.com').replace(/\/$/, '')
export const returnUrlPrefix = (cfg: GoalsConfig) => cfg.premiumSale.payment.returnUrlPrefix || `${appUrl()}/pay/return`
export const MAX_PENDING_PER_USER = 3

/** Kesiapan di sisi server: aturan config + adapter benar-benar siap (mis. PAYMENT_WEBHOOK_SECRET ada). */
export function serverReadiness(cfg: GoalsConfig): Readiness {
  const base = paymentReadiness(cfg.premiumSale, { sandbox: isSandbox() })
  if (!base.ready) return base
  const adapter = getAdapter(cfg.premiumSale.payment.provider)
  return adapter && adapter.isConfigured() ? base : { ready: false, reason: 'no_provider' }
}

/** Host yang boleh dimuat di webview pembayaran: host checkout, host return, dan host tambahan dari backoffice. */
export function allowedHostsFor(cfg: GoalsConfig, checkoutUrl: string | null): string[] {
  const hosts = [checkoutUrl ? hostOf(checkoutUrl) : null, hostOf(returnUrlPrefix(cfg)), ...cfg.premiumSale.payment.allowedHosts]
  return [...new Set(hosts.filter((h): h is string => !!h))]
}

export type OrderView = {
  id: string; orderNo: string; planKey: string; planKind: string; planName: string | null; months: number; durationDays: number | null; totalIdr: number
  status: string
  /** null untuk paket persetujuan (tidak ada batas bayar). */
  expiresAt: string | null
  method: string | null; paidAt: string | null
  periodStart: string | null; periodEnd: string | null; failureReason: string | null; createdAt: string
}
/** Nama tampil paket persetujuan ('trial' → 'Trial'); paket berbayar dinamai app dari jumlah bulan. */
export const planNameOf = (key: string, kind: string) => (kind === 'approval' ? key.charAt(0).toUpperCase() + key.slice(1) : null)
const iso = (d: Date | null) => (d ? d.toISOString() : null)
export function orderView(o: PremiumOrder): OrderView {
  return {
    id: o.id, orderNo: o.orderNo, planKey: o.planKey, planKind: o.planKind, planName: planNameOf(o.planKey, o.planKind), months: o.months,
    durationDays: o.durationDays, totalIdr: o.totalIdr, status: o.status,
    expiresAt: iso(o.expiresAt), method: o.method, paidAt: iso(o.paidAt), periodStart: iso(o.periodStart),
    periodEnd: iso(o.periodEnd), failureReason: o.failureReason, createdAt: o.createdAt.toISOString(),
  }
}

/** Kedaluwarsa malas: pesanan pending yang lewat batas bayar jadi expired (cron harian melakukan hal yang sama untuk semua user). */
export async function expireStale(userId?: string) {
  const cond = userId
    ? and(eq(premiumOrders.status, 'pending'), lt(premiumOrders.expiresAt, new Date()), eq(premiumOrders.userId, userId))
    : and(eq(premiumOrders.status, 'pending'), lt(premiumOrders.expiresAt, new Date()))
  const rows = await db.update(premiumOrders).set({ status: 'expired', failureReason: 'expired', updatedAt: new Date() })
    .where(cond).returning({ id: premiumOrders.id })
  return rows.length
}

/** 'GZ-261113-0042': YYMMDD (WIB) + urut harian. */
export async function nextOrderNo(now: Date, bump = 0): Promise<string> {
  const day = wibDateISO(now).replace(/-/g, '').slice(2)
  const prefix = `GZ-${day}-`
  const [{ n }] = await db.select({ n: count() }).from(premiumOrders).where(like(premiumOrders.orderNo, `${prefix}%`))
  return `${prefix}${String(Number(n) + 1 + bump).padStart(4, '0')}`
}

const isUniqueViolation = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: string }).code === '23505'

export async function createPendingOrder(input: {
  userId: string; planKey: string; months: number; priceIdr: number; feeIdr: number; provider: string; platform: string | null; ttlHours: number
}): Promise<PremiumOrder> {
  const now = new Date()
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await db.insert(premiumOrders).values({
        orderNo: await nextOrderNo(now, attempt), userId: input.userId, planKey: input.planKey, months: input.months,
        priceIdr: input.priceIdr, feeIdr: input.feeIdr, totalIdr: input.priceIdr + input.feeIdr, status: 'pending',
        provider: input.provider, platform: input.platform, expiresAt: new Date(now.getTime() + input.ttlHours * 3600_000),
      }).returning()
      return row
    } catch (e) {
      if (!isUniqueViolation(e) || attempt === 4) throw e
    }
  }
  throw new Error('Gagal membuat nomor pesanan')
}

export type ApplyResult =
  | { ok: true; changed: boolean; status: string }
  | { ok: false; code: 'not_found' | 'amount_mismatch' }

/**
 * Terapkan hasil pembayaran dalam SATU transaksi (kunci baris pesanan dan user). Dipakai webhook PG dan simulasi sandbox.
 * P1: satu-satunya jalur (selain Beri/Cabut Premium di backoffice) yang mengubah users.premium_until.
 */
export async function applyPaymentResult(
  orderId: string,
  event: ApplyEvent & { method?: string; raw?: unknown },
  now: Date = new Date(),
): Promise<ApplyResult> {
  return db.transaction(async tx => {
    const [order] = await tx.select().from(premiumOrders).where(eq(premiumOrders.id, orderId)).for('update')
    if (!order) return { ok: false as const, code: 'not_found' as const }
    const [u] = await tx.select({ premiumUntil: users.premiumUntil }).from(users).where(eq(users.id, order.userId)).for('update')
    const d = decideApply({ status: order.status as OrderStatus, totalIdr: order.totalIdr, months: order.months }, event, u?.premiumUntil ?? null, now)

    if (d.kind === 'reject') {
      console.warn(`[premium] nominal webhook ≠ total pesanan ${order.orderNo}: ${event.amountIdr} vs ${order.totalIdr}`)
      return { ok: false as const, code: 'amount_mismatch' as const }
    }
    if (d.kind === 'noop') {
      if (event.raw !== undefined) await tx.update(premiumOrders).set({ rawLastEvent: event.raw as object, updatedAt: now }).where(eq(premiumOrders.id, order.id))
      return { ok: true as const, changed: false, status: order.status }
    }
    if (d.kind === 'paid') {
      if (d.late) console.warn(`[premium] pembayaran masuk untuk pesanan ${order.status}: ${order.orderNo}. Premium tetap diaktifkan.`)
      await tx.update(premiumOrders).set({
        status: 'paid', paidAt: now, periodStart: d.periodStart, periodEnd: d.periodEnd, method: event.method ?? order.method,
        failureReason: null, rawLastEvent: (event.raw ?? null) as object | null, updatedAt: now,
      }).where(eq(premiumOrders.id, order.id))
      await tx.update(users).set({ premiumUntil: d.periodEnd, updatedAt: now }).where(eq(users.id, order.userId))
      return { ok: true as const, changed: true, status: 'paid' }
    }
    await tx.update(premiumOrders).set({
      status: d.status, failureReason: d.failureReason, rawLastEvent: (event.raw ?? null) as object | null, updatedAt: now,
    }).where(eq(premiumOrders.id, order.id))
    return { ok: true as const, changed: true, status: d.status }
  })
}

/** Ambil pesanan milik user (dengan kedaluwarsa malas dan fallback `fetchStatus` adapter bila ada). */
export async function loadUserOrder(userId: string, orderId: string): Promise<PremiumOrder | null> {
  await expireStale(userId)
  let [order] = await db.select().from(premiumOrders).where(and(eq(premiumOrders.id, orderId), eq(premiumOrders.userId, userId))).limit(1)
  if (!order) return null
  if (order.status === 'pending') {
    const adapter = getAdapter(order.provider)
    if (adapter?.fetchStatus) {
      try {
        const st = await adapter.fetchStatus(order)
        if (st !== 'pending') {
          await applyPaymentResult(order.id, st === 'paid' ? { status: 'paid', amountIdr: order.totalIdr } : { status: st })
          ;[order] = await db.select().from(premiumOrders).where(eq(premiumOrders.id, order.id)).limit(1)
        }
      } catch { /* webhook tetap jalur utama; kegagalan cek status PG tidak boleh menggagalkan permintaan app */ }
    }
  }
  return order
}

export async function pendingCount(userId: string): Promise<number> {
  const [{ n }] = await db.select({ n: count() }).from(premiumOrders).where(and(
    eq(premiumOrders.userId, userId), eq(premiumOrders.status, 'pending'), gte(premiumOrders.expiresAt, new Date()),
  ))
  return Number(n)
}

/** Data halaman Status Premium (B9/B11) dan penanda Premium di app. */
export async function premiumStatusFor(userId: string, premiumUntil: Date | null) {
  await expireStale(userId)
  const rows = await db.select().from(premiumOrders).where(eq(premiumOrders.userId, userId))
    .orderBy(desc(premiumOrders.createdAt)).limit(20)
  const [paid] = await db.select().from(premiumOrders)
    .where(and(eq(premiumOrders.userId, userId), eq(premiumOrders.status, 'paid'))).orderBy(desc(sql`coalesce(${premiumOrders.paidAt}, ${premiumOrders.createdAt})`)).limit(1)
  const pending = rows.find(o => o.status === 'pending')
  const requested = rows.find(o => o.status === 'requested')
  const now = Date.now()
  return {
    isPremium: !!premiumUntil && premiumUntil.getTime() > now,
    premiumUntil: iso(premiumUntil),
    current: paid
      ? {
          planKey: paid.planKey, planKind: paid.planKind, planName: planNameOf(paid.planKey, paid.planKind), months: paid.months, durationDays: paid.durationDays,
          priceIdr: paid.priceIdr, periodStart: iso(paid.periodStart), periodEnd: iso(paid.periodEnd), orderNo: paid.orderNo, orderId: paid.id,
        }
      : null,
    pendingOrder: pending ? { id: pending.id, orderNo: pending.orderNo, planKey: pending.planKey, totalIdr: pending.totalIdr, expiresAt: iso(pending.expiresAt) } : null,
    requestedOrder: requested ? { id: requested.id, orderNo: requested.orderNo, planKey: requested.planKey, planName: planNameOf(requested.planKey, requested.planKind) } : null,
    history: rows.map(orderView),
  }
}

export { premiumPeriod }
