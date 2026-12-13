import { createHmac, timingSafeEqual } from 'node:crypto'

/** Rahasia penanda tangan: PAYMENT_SIGN_SECRET, jatuh ke JWT_SECRET (sudah ada di setiap environment). */
function signSecret(): string {
  const s = process.env.PAYMENT_SIGN_SECRET || process.env.JWT_SECRET
  if (!s) throw new Error('PAYMENT_SIGN_SECRET atau JWT_SECRET belum diatur')
  return s
}

export function hmacHex(secret: string, data: string): string {
  return createHmac('sha256', secret).update(data).digest('hex')
}

export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8'), bb = Buffer.from(b, 'utf8')
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

/** Tanda tangan halaman /pay/checkout/[orderId] supaya halaman tidak bisa dibuka untuk pesanan orang lain. */
export function signOrderId(orderId: string): string {
  return hmacHex(signSecret(), `pay-checkout:${orderId}`)
}
export function verifyOrderSig(orderId: string, sig: string | null | undefined): boolean {
  return !!sig && safeEqualHex(signOrderId(orderId), sig)
}

/** Sandbox (staging) saja: env PAYMENT_SANDBOX=1. Di production kontrol simulasi tidak dirender dan endpoint-nya 404. */
export const isSandbox = () => process.env.PAYMENT_SANDBOX === '1'
