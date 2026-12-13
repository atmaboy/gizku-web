import { hmacHex, safeEqualHex, signOrderId } from '@/lib/payments/sign'
import { hostOf } from '@/lib/premiumSale'
import { WebhookAuthError, WebhookPayloadError, type PaymentAdapter } from '@/lib/payments/types'

const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL || 'https://www.gizku.com').replace(/\/$/, '')

function fillTemplate(template: string, orderId: string, extra?: Record<string, string>) {
  const url = template.replace(/\{orderId\}/g, encodeURIComponent(orderId))
  if (!extra) return url
  const q = new URLSearchParams(extra).toString()
  return url + (url.includes('?') ? '&' : '?') + q
}

/**
 * Halaman pembayaran placeholder milik gizku-web (hanya sandbox/staging). Tidak menerima webhook dari luar:
 * hasilnya hanya lewat /api/payments/sandbox (tombol simulasi) yang memakai kode penerapan yang sama dengan webhook.
 */
export const placeholderAdapter: PaymentAdapter = {
  name: 'placeholder',
  isConfigured: () => true,
  async createCheckout(order, ctx) {
    const url = fillTemplate(ctx.checkoutUrlTemplate, order.id, { sig: signOrderId(order.id) })
    return { checkoutUrl: url, allowedHosts: [hostOf(url), hostOf(appUrl())].filter((h): h is string => !!h) }
  },
}

/**
 * Jembatan generik ke halaman PG: `{orderId}` diisi ke URL template (+ tanda tangan `sig`). Webhook-nya JSON
 * `{ orderId | providerRef, status: 'paid'|'failed'|'expired', amountIdr, method? }` bertanda tangan
 * HMAC-SHA256 hex di header `x-signature` memakai env PAYMENT_WEBHOOK_SECRET.
 * PG asli (Midtrans/Xendit/...) ditambah nanti sebagai adapter baru tanpa mengubah API dan app.
 */
export const urlTemplateAdapter: PaymentAdapter = {
  name: 'url_template',
  isConfigured: () => !!process.env.PAYMENT_WEBHOOK_SECRET,
  async createCheckout(order, ctx) {
    const url = fillTemplate(ctx.checkoutUrlTemplate, order.id, { sig: signOrderId(order.id) })
    return { checkoutUrl: url, allowedHosts: [hostOf(url)].filter((h): h is string => !!h) }
  },
  async parseWebhook(req, rawBody) {
    const secret = process.env.PAYMENT_WEBHOOK_SECRET
    if (!secret) throw new WebhookAuthError('PAYMENT_WEBHOOK_SECRET belum diatur')
    const sig = req.headers.get('x-signature') ?? ''
    if (!safeEqualHex(hmacHex(secret, rawBody), sig)) throw new WebhookAuthError('Tanda tangan salah')
    let b: Record<string, unknown>
    try { b = JSON.parse(rawBody) } catch { throw new WebhookPayloadError('Body bukan JSON') }
    const ref = typeof b.orderId === 'string' ? b.orderId : typeof b.providerRef === 'string' ? b.providerRef : ''
    const status = b.status
    const amount = Number(b.amountIdr)
    if (!ref || (status !== 'paid' && status !== 'failed' && status !== 'expired') || !Number.isFinite(amount)) {
      throw new WebhookPayloadError('Payload webhook tidak lengkap')
    }
    return { orderRef: ref, status, amountIdr: amount, method: typeof b.method === 'string' ? b.method : undefined, raw: b }
  },
}
