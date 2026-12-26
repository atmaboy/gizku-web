/**
 * Alur beli Premium untuk app (Bearer token). Server mengendalikan semuanya: app hanya mengirim `planKey` dan membuka `checkoutUrl`.
 *   GET  ?action=plans&platform=android   paket + harga (hanya user yang boleh beli)
 *   POST ?action=checkout {planKey, platform}
 *   GET  ?action=order&id=…
 *   POST ?action=cancel {id}
 *   GET  ?action=status
 *   POST ?action=request {planKey, source}            paket persetujuan (Trial): pesanan Rp0 status requested
 *   GET  ?action=feedback_prompt                       sheet feedback paket yang jatuh tempo
 *   POST ?action=feedback {orderId, stage, rating, comment}
 *   POST ?action=feedback_dismiss {orderId, stage}
 *   POST ?action=welcome_seen {orderId}                sheet "Premium aktif" sudah tampil
 */
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { users } from '@/drizzle/schema'
import { eq } from 'drizzle-orm'
import { verifyToken, extractToken } from '@/lib/auth'
import { getGlobalLimit } from '@/lib/admin'
import { ok, err, setCors } from '@/lib/utils'
import { getGoalsConfig } from '@/lib/goalsConfig.server'
import { canBuy, catalogOf, planViews, premiumPeriodFor, saleForApp } from '@/lib/premiumSale'
import {
  createApprovalRequest, feedbackPrompt, hasActivePaidPlan, manualFeedbackInfo, markFeedbackStage, markWelcomeSeen, requestStates, submitFeedback, welcomeInfo,
} from '@/lib/premiumApproval.server'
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

const appVersion = (req: NextRequest) => req.headers.get('x-app-version')
const json = (body: unknown, status: number) => { const h = new Headers(); setCors(h); return Response.json(body, { status, headers: h }) }
const UUID_RE = /^[0-9a-f-]{36}$/i

async function loadUser(userId: string) {
  const [u] = await db.select({ email: users.email, emailVerifiedAt: users.emailVerifiedAt, premiumUntil: users.premiumUntil, username: users.username }).from(users).where(eq(users.id, userId)).limit(1)
  return u ?? null
}

export async function GET(req: NextRequest) {
  const user = await authUser(req)
  if (!user) return err('Token tidak valid', 401)
  const action = req.nextUrl.searchParams.get('action')
  const u = await loadUser(user.userId)
  if (!u) return err('User tidak ditemukan', 404)
  const cfg = await getGoalsConfig()
  const sale = saleForApp(cfg.premiumSale, appVersion(req))

  if (action === 'plans') {
    const allowed = canBuy(sale, { email: u.emailVerifiedAt ? u.email : null, platform: platformOf(req) })
    if (!allowed) return err('Pembelian Premium belum tersedia', 403, 'not_available')
    // Kartu Trial disembunyikan untuk user yang sedang Premium dari paket berbayar.
    const paidActive = await hasActivePaidPlan(user.userId)
    const views = planViews(sale).filter(p => p.kind === 'paid' || !paidActive)
    if (views.length === 0) return err('Pembelian Premium belum tersedia', 403, 'not_available')
    const states = await requestStates(user.userId, sale.plans)
    const plans = views.map(p => (p.kind === 'approval'
      ? { ...p, name: p.key.charAt(0).toUpperCase() + p.key.slice(1), request: states.get(p.key) ?? { state: 'available', retryAfter: null } }
      : p))
    const active = !!u.premiumUntil && u.premiumUntil.getTime() > Date.now()
    const firstOpen = plans.find(p => p.kind === 'paid' || (p as { request?: { state: string } }).request?.state === 'available') ?? plans[0]
    return ok({
      catalog: catalogOf(sale, allowed),
      plans,
      defaultPlan: plans.some(p => p.key === sale.defaultPlan) ? sale.defaultPlan : firstOpen.key,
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
    const [base, feedback, welcome] = await Promise.all([
      premiumStatusFor(user.userId, u.premiumUntil), manualFeedbackInfo(user.userId, cfg), welcomeInfo(user.userId),
    ])
    return ok({ ...base, feedback, welcome })
  }

  // Halaman Progres web (/main/progres): info saja. Premium tidak dijual di web.
  if (action === 'web_info') {
    const { getPublishedLanding } = await import('@/lib/landing/repo')
    const landing = await getPublishedLanding().catch(() => null)
    const st = landing?.content.settings.stores
    const stores = st ? (['googlePlay', 'appStore'] as const).filter(k => st[k].status === 'live' && !!st[k].url).map(k => (k === 'googlePlay' ? 'Google Play' : 'App Store')) : []
    const mask = (e: string | null) => {
      if (!e || !e.includes('@')) return null
      const [name, domain] = e.split('@')
      return `${name.slice(0, 2)}${'•'.repeat(Math.max(1, Math.min(6, name.length - 2)))}@${domain}`
    }
    return ok({
      isPremium: !!u.premiumUntil && u.premiumUntil.getTime() > Date.now(),
      premiumDailyQuota: cfg.premiumSale.premiumDailyQuota,
      stores,
      emailMasked: mask(u.email),
    })
  }

  if (action === 'feedback_prompt') {
    return ok({ prompt: await feedbackPrompt(user.userId, cfg) })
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
  const sale = saleForApp(cfg.premiumSale, appVersion(req))

  if (action === 'request') {
    const platform = platformOf(req, body?.platform)
    if (!canBuy(sale, { email: u.emailVerifiedAt ? u.email : null, platform })) return err('Paket Premium belum tersedia', 403, 'not_available')
    const plan = sale.plans.find(p => p.key === body?.planKey && p.active)
    if (!plan || plan.kind !== 'approval') return err('Paket tidak valid', 400, 'invalid_plan')
    const source = typeof body?.source === 'string' && /^[a-z_]{1,32}$/.test(body.source) ? body.source : null
    const r = await createApprovalRequest(user.userId, plan, source)
    if (!r.ok) {
      const msg = { cooldown: 'Permintaan sebelumnya ditolak. Coba lagi nanti.', used: 'Paket ini hanya sekali per akun', inactive: 'Paket tidak tersedia', already_premium: 'Premium kamu sedang aktif' }[r.code]
      return json({ error: msg, code: r.code, retryAfter: r.retryAfter ? r.retryAfter.toISOString() : null }, 409)
    }
    return ok({ order: orderView(r.order), requestedAt: r.order.createdAt.toISOString() })
  }

  if (action === 'feedback') {
    const rating = Number(body?.rating)
    const stage = body?.stage
    const comment = typeof body?.comment === 'string' ? body.comment : ''
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return err('Rating harus 1–5', 400, 'invalid_rating')
    if (!['mid', 'end', 'manual'].includes(stage)) return err('Tahap tidak valid')
    if (comment.length > 1000) return err('Komentar maksimal 1.000 karakter')
    if (typeof body?.orderId !== 'string' || !UUID_RE.test(body.orderId)) return err('Paket tidak ditemukan', 404)
    const r = await submitFeedback({ userId: user.userId, username: u.username, orderId: body.orderId, stage, rating, comment })
    if (!r.ok) return err('Paket tidak ditemukan', 404)
    return ok({ ok: true })
  }

  if (action === 'feedback_dismiss') {
    if (typeof body?.orderId !== 'string' || !UUID_RE.test(body.orderId)) return err('Paket tidak ditemukan', 404)
    if (body?.stage !== 'mid' && body?.stage !== 'end') return ok({ ok: true })
    await markFeedbackStage(user.userId, body.orderId, body.stage)
    return ok({ ok: true })
  }

  if (action === 'welcome_seen') {
    if (typeof body?.orderId !== 'string' || !UUID_RE.test(body.orderId)) return err('Paket tidak ditemukan', 404)
    await markWelcomeSeen(user.userId, body.orderId)
    return ok({ ok: true })
  }

  if (action === 'checkout') {
    // P3: urutan wajib. Pesanan baru boleh dibuat HANYA setelah semua pengaman lolos.
    const platform = platformOf(req, body?.platform)
    if (!canBuy(sale, { email: u.emailVerifiedAt ? u.email : null, platform })) return err('Pembelian Premium belum tersedia', 403, 'not_available')
    const ready = serverReadiness(cfg)
    if (!ready.ready) {
      const h = new Headers(); setCors(h)
      return Response.json({ error: 'Pembayaran belum tersedia', code: 'payment_unavailable', reason: ready.reason }, { status: 409, headers: h })
    }
    const plan = typeof body?.planKey === 'string' ? planViews(sale).find(p => p.key === body.planKey) : undefined
    if (!plan) return err('Paket tidak valid', 400, 'invalid_plan')
    if (plan.kind === 'approval') return err('Paket ini diminta lewat persetujuan, bukan dibayar', 400, 'use_request')
    const adapter = getAdapter(sale.payment.provider)
    if (!adapter) return err('Pembayaran belum tersedia', 409, 'payment_unavailable')

    await expireStale(user.userId)
    // Pesanan menunggu dengan paket yang sama dipakai ulang (tombol Bayar ditekan berkali-kali tidak membuat pesanan baru).
    const [existing] = await db.select().from(premiumOrders).where(and(
      eqOp(premiumOrders.userId, user.userId), eqOp(premiumOrders.status, 'pending'), eqOp(premiumOrders.planKey, plan.key),
    )).limit(1)
    const period = premiumPeriodFor(new Date(), u.premiumUntil, { unit: 'month', value: plan.months })
    const respond = (o: typeof existing, checkoutUrl: string) => ok({
      order: { ...orderView(o), estimatedStart: period.start.toISOString(), estimatedEnd: period.end.toISOString() },
      checkoutUrl, returnUrlPrefix: returnUrlPrefix(cfg), allowedHosts: allowedHostsFor(cfg, checkoutUrl),
    })
    if (existing?.checkoutUrl && existing.expiresAt && existing.expiresAt.getTime() > Date.now()) return respond(existing, existing.checkoutUrl)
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
    if (order.status === 'requested') {
      const [c] = await db.update(premiumOrders).set({ status: 'cancelled', failureReason: 'cancelled_by_user', updatedAt: new Date() })
        .where(and(eqOp(premiumOrders.id, order.id), eqOp(premiumOrders.status, 'requested'))).returning()
      return ok({ order: orderView(c ?? order) })
    }
    if (order.status !== 'pending') return err('Hanya pesanan yang menunggu pembayaran yang bisa dibatalkan', 409, 'not_pending')
    try { await getAdapter(order.provider)?.cancel?.(order) } catch { /* pembatalan di PG best-effort */ }
    await applyPaymentResult(order.id, { status: 'cancelled' })
    const fresh = await loadUserOrder(user.userId, id)
    return ok({ order: orderView(fresh ?? order) })
  }

  return err('Action tidak dikenal')
}
