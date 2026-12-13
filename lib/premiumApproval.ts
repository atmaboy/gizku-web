/**
 * Aturan murni paket persetujuan admin (Trial): boleh minta atau tidak, keputusan setujui, dan kapan feedback muncul.
 * Tanpa db. Dipakai lib/premium.server.ts dan diuji di lib/premiumApproval.test.ts.
 */
import { premiumPeriodFor, type ApprovalSettings, type PlanDuration, type SalePlan } from '@/lib/premiumSale'

const DAY = 86_400_000

export type RequestState = 'ok' | 'pending' | 'cooldown' | 'used' | 'inactive'
export type HistoryRow = { status: string; decidedAt: Date | null; createdAt: Date }

/** Boleh minta paket persetujuan? `history` = semua pesanan user untuk paket ini. */
export function canRequest(plan: Pick<SalePlan, 'active' | 'approval'>, history: HistoryRow[], now: Date): { state: RequestState; retryAfter: Date | null } {
  if (!plan.active || !plan.approval) return { state: 'inactive', retryAfter: null }
  if (history.some(h => h.status === 'requested')) return { state: 'pending', retryAfter: null }
  if (plan.approval.oncePerUser && history.some(h => h.status === 'paid')) return { state: 'used', retryAfter: null }
  const declined = history.filter(h => h.status === 'declined').map(h => (h.decidedAt ?? h.createdAt).getTime())
  if (declined.length && plan.approval.cooldownDays > 0) {
    const retry = new Date(Math.max(...declined) + plan.approval.cooldownDays * DAY)
    if (retry.getTime() > now.getTime()) return { state: 'cooldown', retryAfter: retry }
  }
  return { state: 'ok', retryAfter: null }
}

export type ApproveDecision =
  | { kind: 'noop'; reason: 'not_requested' }
  | { kind: 'reject'; reason: 'already_premium' | 'bad_days' }
  | { kind: 'paid'; periodStart: Date; periodEnd: Date; days: number }

/**
 * Setujui permintaan: hanya `requested` (atau `declined` untuk setuju ulang). User yang sedang Premium dari paket BERBAYAR
 * ditolak (`already_premium`). Premium dari paket persetujuan lain atau Beri Premium manual: masa baru menyambung dari tanggal berakhir.
 */
export function decideApprove(
  order: { status: string },
  days: number,
  userPremiumUntil: Date | null,
  hasActivePaidPlan: boolean,
  now: Date,
): ApproveDecision {
  if (!Number.isInteger(days) || days < 1 || days > 365) return { kind: 'reject', reason: 'bad_days' }
  if (order.status !== 'requested' && order.status !== 'declined') return { kind: 'noop', reason: 'not_requested' }
  if (hasActivePaidPlan) return { kind: 'reject', reason: 'already_premium' }
  const { start, end } = premiumPeriodFor(now, userPremiumUntil, { unit: 'day', value: days })
  return { kind: 'paid', periodStart: start, periodEnd: end, days }
}

export type FeedbackStage = 'mid' | 'end'

/** Tahap feedback yang jatuh tempo untuk pesanan aktif, atau null. Kalau dua tahap jatuh tempo bersamaan, hanya `end` yang tampil. */
export function feedbackStage(
  order: { periodStart: Date | null; periodEnd: Date | null; feedbackMidAt: Date | null; feedbackEndAt: Date | null },
  fb: ApprovalSettings['feedback'],
  now: Date,
): FeedbackStage | null {
  if (!fb.enabled || !order.periodStart || !order.periodEnd) return null
  if (now.getTime() >= order.periodEnd.getTime() || now.getTime() < order.periodStart.getTime()) return null
  const endDue = !order.feedbackEndAt && now.getTime() >= order.periodEnd.getTime() - fb.beforeEnd * DAY
  if (endDue) return 'end'
  const midDue = !order.feedbackMidAt && now.getTime() >= order.periodStart.getTime() + fb.day * DAY
  return midDue ? 'mid' : null
}

/** Hari ke-N sejak mulai (1 = hari pertama) dan total hari, untuk teks sheet feedback. */
export function dayOfPeriod(start: Date, end: Date, now: Date): { dayOf: number; days: number; daysLeft: number } {
  const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY))
  const dayOf = Math.min(days, Math.max(1, Math.floor((now.getTime() - start.getTime()) / DAY) + 1))
  return { dayOf, days, daysLeft: Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY)) }
}

export type { PlanDuration }
