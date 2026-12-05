/**
 * Alur beli Premium untuk app (Bearer token). Server mengendalikan semuanya: app hanya mengirim `planKey` dan membuka `checkoutUrl`.
 *   GET  ?action=plans&platform=android   paket + harga (hanya user yang boleh beli)
 *   POST ?action=checkout {planKey, platform}
 *   GET  ?action=order&id=…
 *   POST ?action=cancel {id}
 *   GET  ?action=status
 */
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { users } from '@/drizzle/schema'
import { eq } from 'drizzle-orm'
import { verifyToken, extractToken } from '@/lib/auth'
import { getGlobalLimit } from '@/lib/admin'
import { ok, err, setCors } from '@/lib/utils'
import { getGoalsConfig } from '@/lib/goalsConfig.server'
import { canBuy, planViews, premiumPeriod } from '@/lib/premiumSale'
import { getAdapter } from '@/lib/payments'
import {
  MAX_PENDING_PER_USER, allowedHostsFor, applyPaymentResult, createPendingOrder, expireStale, loadUserOrder, orderView,
  pendingCount, premiumStatusFor, returnUrlPrefix, serverReadiness,
} from '@/lib/premium.server'
import { premiumOrders } from '@/drizzle/schema'
import { and, eq as eqOp } from 'drizzle-orm'

export const dynamic = 'force-dynamic'

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

async function authUser(req: NextRequest) {
  const token = extractToken(req.headers.get('Authorization'))
  if (!token) return null
  try {
    const p = await verifyToken(token)
    return p.userId ? (p as { userId: string; username: string; role: string }) : null
  } catch { return null }
}

const platformOf = (req: NextRequest, fromBody?: unknown) => {
  const v = (typeof fromBody === 'string' && fromBody) || req.nextUrl.searchParams.get('platform') || req.headers.get('x-app-platform')
  return v === 'android' || v === 'ios' ? v : null
}

async function loadUser(userId: string) {
  const [u] = await db.select({ email: users.email, premiumUntil: users.premiumUntil }).from(users).where(eq(users.id, userId)).limit(1)
  return u ?? null
}

export async function GET(req: NextRequest) {
  const user = await authUser(req)
  if (!user) return err('Token tidak valid', 401)
  const action = req.nextUrl.searchParams.get('action')
  const u = await loadUser(user.userId)
  if (!u) return err('User tidak ditemukan', 404)
  const cfg = await getGoalsConfig()
  const sale = cfg.premiumSale

  if (action === 'plans') {
    if (!canBuy(sale, { email: u.email, platform: platformOf(req) })) return err('Pembelian Premium belum tersedia', 403, 'not_available')
    const plans = planViews(sale)
    if (plans.length === 0) return err('Pembelian Premium belum tersedia', 403, 'not_available')
    const active = !!u.premiumUntil && u.premiumUntil.getTime() > Date.now()
    return ok({
      plans,
      defaultPlan: plans.some(p => p.key === sale.defaultPlan) ? sale.defaultPlan : plans[0].key,
      feeIdr: sale.feeIdr,
      premiumDailyQuota: sale.premiumDailyQuota,
      freeDailyQuota: await getGlobalLimit(),
      currentPremiumUntil: active ? u.premiumUntil!.toISOString() : null,
    })
  }

  if (action === 'order') {
    const id = req.nextUrl.searchParams.get('id') || ''
    if (!/^[0-9a-f-]{36}$/i.test(id)) return err('Pesanan tidak ditemukan', 404)
    const order = await loadUserOrder(user.userId, id)
    if (!order) return err('Pesanan tidak ditemukan', 404)
    return ok({
      order: orderView(order),
      // Untuk "Lanjutkan pembayaran" pada pesanan yang masih menunggu.
      ...(order.status === 'pending' && order.checkoutUrl
        ? { checkoutUrl: order.checkoutUrl, returnUrlPrefix: returnUrlPrefix(cfg), allowedHosts: allowedHostsFor(cfg, order.checkoutUrl) }
        : {}),
    })
  }

  if (action === 'status') {
    return ok(await premiumStatusFor(user.userId, u.premiumUntil))
  }

  return err('Action tidak dikenal')
}

export async function POST(req: NextRequest) {
  const user = await authUser(req)
  if (!user) return err('Token tidak valid', 401)
  const action = req.nextUrl.searchParams.get('action')
  const body = await req.json().catch(() => null)
  const u = await loadUser(user.userId)
  if (!u) return err('User tidak ditemukan', 404)
  const cfg = await getGoalsConfig()
  const sale = cfg.premiumSale

  if (action === 'checkout') {
    // P3: urutan wajib. Pesanan baru boleh dibuat HANYA setelah semua pengaman lolos.
    const platform = platformOf(req, body?.platform)
    if (!canBuy(sale, { email: u.email, platform })) return err('Pembelian Premium belum tersedia', 403, 'not_available')
    const ready = serverReadiness(cfg)
    if (!ready.ready) {
      const h = new Headers(); setCors(h)
      return Response.json({ error: 'Pembayaran belum tersedia', code: 'payment_unavailable', reason: ready.reason }, { status: 409, headers: h })
    }
    const plan = typeof body?.planKey === 'string' ? planViews(sale).find(p => p.key === body.planKey) : undefined
    if (!plan) return err('Paket tidak valid', 400, 'invalid_plan')
    const adapter = getAdapter(sale.payment.provider)
    if (!adapter) return err('Pembayaran belum tersedia', 409, 'payment_unavailable')

    await expireStale(user.userId)
    // Pesanan menunggu dengan paket yang sama dipakai ulang (tombol Bayar ditekan berkali-kali tidak membuat pesanan baru).
    const [existing] = await db.select().from(premiumOrders).where(and(
      eqOp(premiumOrders.userId, user.userId), eqOp(premiumOrders.status, 'pending'), eqOp(premiumOrders.planKey, plan.key),
    )).limit(1)
    const period = premiumPeriod(new Date(), u.premiumUntil, plan.months)
    const respond = (o: typeof existing, checkoutUrl: string) => ok({
      order: { ...orderView(o), estimatedStart: period.start.toISOString(), estimatedEnd: period.end.toISOString() },
      checkoutUrl, returnUrlPrefix: returnUrlPrefix(cfg), allowedHosts: allowedHostsFor(cfg, checkoutUrl),
    })
    if (existing?.checkoutUrl && existing.expiresAt.getTime() > Date.now()) return respond(existing, existing.checkoutUrl)
    if (await pendingCount(user.userId) >= MAX_PENDING_PER_USER) return err('Terlalu banyak pesanan yang menunggu pembayaran', 429, 'too_many_pending')

    const order = await createPendingOrder({
      userId: user.userId, planKey: plan.key, months: plan.months, priceIdr: plan.priceIdr, feeIdr: sale.feeIdr,
      provider: sale.payment.provider, platform, ttlHours: sale.paymentTtlHours,
    })
    try {
      const co = await adapter.createCheckout(order, {
        checkoutUrlTemplate: sale.payment.checkoutUrlTemplate, returnUrl: returnUrlPrefix(cfg), user: { email: u.email },
      })
      const [saved] = await db.update(premiumOrders).set({ checkoutUrl: co.checkoutUrl, providerRef: co.providerRef ?? null, updatedAt: new Date() })
        .where(eq(premiumOrders.id, order.id)).returning()
      return respond(saved, co.checkoutUrl)
    } catch {
      await applyPaymentResult(order.id, { status: 'failed', failureReason: 'provider_error' })
      return err('Gagal menyiapkan pembayaran', 502, 'provider_error')
    }
  }

  if (action === 'cancel') {
    const id = typeof body?.id === 'string' ? body.id : ''
    if (!/^[0-9a-f-]{36}$/i.test(id)) return err('Pesanan tidak ditemukan', 404)
    const order = await loadUserOrder(user.userId, id)
    if (!order) return err('Pesanan tidak ditemukan', 404)
    if (order.status !== 'pending') return err('Hanya pesanan yang menunggu pembayaran yang bisa dibatalkan', 409, 'not_pending')
    try { await getAdapter(order.provider)?.cancel?.(order) } catch { /* pembatalan di PG best-effort */ }
    await applyPaymentResult(order.id, { status: 'cancelled' })
    const fresh = await loadUserOrder(user.userId, id)
    return ok({ order: orderView(fresh ?? order) })
  }

  return err('Action tidak dikenal')
}
