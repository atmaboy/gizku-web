/**
 * Webhook Payment Gateway. Tanda tangan diverifikasi adapter; nominal harus sama dengan total pesanan (P2);
 * penerapannya idempoten dan dalam satu transaksi (lib/premium.server.ts applyPaymentResult).
 * Dikecualikan dari gerbang maintenance (callback pihak ketiga, lihat lib/maintenanceGate.ts).
 */
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { premiumOrders } from '@/drizzle/schema'
import { and, eq, or } from 'drizzle-orm'
import { ok, err } from '@/lib/utils'
import { getAdapter } from '@/lib/payments'
import { WebhookAuthError, WebhookPayloadError } from '@/lib/payments/types'
import { applyPaymentResult } from '@/lib/premium.server'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  const adapter = getAdapter(provider)
  // Placeholder tidak menerima webhook dari luar; hanya adapter yang punya parseWebhook.
  if (!adapter?.parseWebhook) return err('Provider tidak dikenal', 404)
  const raw = await req.text()
  let ev
  try {
    ev = await adapter.parseWebhook(req, raw)
  } catch (e) {
    if (e instanceof WebhookAuthError) { console.warn(`[premium] webhook ${provider}: tanda tangan ditolak`); return err('Tanda tangan tidak valid', 401) }
    if (e instanceof WebhookPayloadError) return err(e.message, 400)
    return err('Webhook tidak bisa diproses', 400)
  }
  const isUuid = /^[0-9a-f-]{36}$/i.test(ev.orderRef)
  const [order] = await db.select({ id: premiumOrders.id }).from(premiumOrders).where(and(
    eq(premiumOrders.provider, provider),
    isUuid ? or(eq(premiumOrders.id, ev.orderRef), eq(premiumOrders.providerRef, ev.orderRef)) : eq(premiumOrders.providerRef, ev.orderRef),
  )).limit(1)
  if (!order) return err('Pesanan tidak ditemukan', 404)
  const r = await applyPaymentResult(order.id, { status: ev.status, amountIdr: ev.amountIdr, method: ev.method, raw: ev.raw })
  if (!r.ok) return err(r.code === 'amount_mismatch' ? 'Nominal tidak cocok' : 'Pesanan tidak ditemukan', r.code === 'amount_mismatch' ? 400 : 404)
  return ok({ ok: true, changed: r.changed, status: r.status })
}
