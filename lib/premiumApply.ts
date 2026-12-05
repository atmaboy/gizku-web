/**
 * Keputusan penerapan hasil pembayaran (murni). Dipakai webhook PG dan simulasi sandbox lewat SATU kode
 * (lib/premium.server.ts applyPaymentResult), supaya yang diuji di staging sama dengan yang jalan di production.
 */
import { premiumPeriod } from '@/lib/premiumSale'

export type OrderStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'cancelled'
export type ApplyEvent = {
  status: 'paid' | 'failed' | 'expired' | 'cancelled'
  /** Wajib untuk 'paid' (nominal harus sama dengan total pesanan). */
  amountIdr?: number
  failureReason?: string
}

export type ApplyDecision =
  | { kind: 'noop'; reason: 'already_paid' | 'not_pending' }
  | { kind: 'reject'; reason: 'amount_mismatch' }
  | { kind: 'paid'; periodStart: Date; periodEnd: Date; late: boolean }
  | { kind: 'status'; status: 'failed' | 'expired' | 'cancelled'; failureReason: string }

export function decideApply(
  order: { status: OrderStatus; totalIdr: number; months: number },
  event: ApplyEvent,
  userPremiumUntil: Date | null,
  now: Date,
): ApplyDecision {
  if (event.status === 'paid') {
    // P2: nominal dari PG harus sama dengan total yang di-snapshot saat pesanan dibuat.
    if (event.amountIdr !== order.totalIdr) return { kind: 'reject', reason: 'amount_mismatch' }
    // Idempoten: webhook ganda tidak memperpanjang dua kali.
    if (order.status === 'paid') return { kind: 'noop', reason: 'already_paid' }
    // Sukses dari PG untuk pesanan yang sudah expired/failed/cancelled: uang sudah masuk, tetap aktifkan (late = peringatan log).
    const { start, end } = premiumPeriod(now, userPremiumUntil, order.months)
    return { kind: 'paid', periodStart: start, periodEnd: end, late: order.status !== 'pending' }
  }
  // Status akhir tidak bisa turun: paid tidak jadi failed/expired; failed tidak jadi expired.
  if (order.status !== 'pending') return { kind: 'noop', reason: 'not_pending' }
  const defaultReason = event.status === 'expired' ? 'expired' : event.status === 'cancelled' ? 'cancelled_by_user' : 'declined'
  return { kind: 'status', status: event.status, failureReason: event.failureReason ?? defaultReason }
}
