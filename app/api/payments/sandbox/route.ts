/**
 * Simulasi pembayaran untuk staging (PAYMENT_SANDBOX=1). Memakai kode penerapan yang SAMA dengan webhook.
 * Di production endpoint ini 404.
 */
import { NextRequest } from 'next/server'
import { ok, err } from '@/lib/utils'
import { isSandbox, verifyOrderSig } from '@/lib/payments/sign'
import { applyPaymentResult } from '@/lib/premium.server'
import { db } from '@/lib/db'
import { premiumOrders } from '@/drizzle/schema'
import { eq } from 'drizzle-orm'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  if (!isSandbox()) return new Response(null, { status: 404 })
  if (req.nextUrl.searchParams.get('action') !== 'simulate') return err('Action tidak dikenal')
  const body = await req.json().catch(() => null)
  const orderId = typeof body?.orderId === 'string' ? body.orderId : ''
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !verifyOrderSig(orderId, body?.sig)) return err('Tanda tangan tidak valid', 401)
  const [order] = await db.select().from(premiumOrders).where(eq(premiumOrders.id, orderId)).limit(1)
  if (!order) return err('Pesanan tidak ditemukan', 404)
  const result = body?.result
  if (result === 'pending') return ok({ ok: true, status: order.status })
  if (result !== 'success' && result !== 'failed') return err('Hasil tidak valid')
  const r = await applyPaymentResult(orderId, result === 'success'
    ? { status: 'paid', amountIdr: order.totalIdr, method: 'QRIS' }
    : { status: 'failed', failureReason: 'declined' })
  if (!r.ok) return err('Pesanan tidak bisa diproses', 400)
  return ok({ ok: true, status: r.status })
}
