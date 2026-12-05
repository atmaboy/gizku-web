/** Beri/cabut Premium manual dari backoffice (QA dan beta, sebelum pembelian dibuka). */

/** Pilihan durasi di backoffice (hari). */
export const PREMIUM_GRANT_DAYS = [7, 30, 90, 365] as const
export type PremiumGrantDays = (typeof PREMIUM_GRANT_DAYS)[number]

export type PremiumGrantInput = { days: number | null }

/** Tanggal berakhir Premium dari `days` (null = cabut). Mengembalikan error bila durasi tidak diizinkan. */
export function resolvePremiumUntil(input: PremiumGrantInput, now: Date = new Date()): { until: Date | null } | { error: string } {
  if (input.days === null) return { until: null }
  if (!(PREMIUM_GRANT_DAYS as readonly number[]).includes(input.days)) return { error: 'Durasi Premium tidak valid' }
  return { until: new Date(now.getTime() + input.days * 86_400_000) }
}
