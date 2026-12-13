/**
 * Kuota analisa Premium: saat Premium aktif, lantai limit harian = maks(lantai biasa, kuota Premium).
 * User dengan limit khusus yang lebih tinggi (mis. 15) tetap 15. Tier "Request Limit" tetap menambah di atasnya
 * (computeEffectiveLimit di lib/limitLedger.ts memakai lantai ini).
 */
export function applyPremiumFloor(floor: number, premiumUntil: Date | string | null | undefined, premiumDailyQuota: number, now: number = Date.now()): number {
  const active = !!premiumUntil && new Date(premiumUntil).getTime() > now
  return active ? Math.max(floor, premiumDailyQuota) : floor
}
