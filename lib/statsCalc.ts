/**
 * Kalkulasi progres (murni, tanpa db): pembagian minggu/bulan, status ±toleransi, hari tercatat, rata-rata.
 * Semua tanggal adalah kalender WIB (YYYY-MM-DD). Minggu = Senin–Minggu.
 */
import { addDaysISO, wibDateISO } from '@/lib/utils'

export type DayStatus = 'on' | 'under' | 'over' | 'none' | 'future'
export type MealRow = { loggedAt: Date | string; kcal: number }

/** Status asupan terhadap target: none (0 kkal), under (< 100−tol%), on (±tol%), over (> 100+tol%). */
export function intakeStatus(kcal: number, target: number, tolPct: number): Exclude<DayStatus, 'future'> {
  if (kcal <= 0) return 'none'
  if (kcal < target * (100 - tolPct) / 100) return 'under'
  if (kcal > target * (100 + tolPct) / 100) return 'over'
  return 'on'
}

/** Jumlahkan kkal per tanggal WIB. Meal jam 23.30 WIB dan 00.10 WIB jatuh ke hari yang berbeda. */
export function bucketByWibDay(rows: MealRow[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) {
    const d = wibDateISO(r.loggedAt)
    out[d] = (out[d] ?? 0) + r.kcal
  }
  return out
}

/** Hari dalam seminggu, 0 = Senin … 6 = Minggu. */
export function weekdayIndex(date: string): number {
  return (new Date(`${date}T00:00:00.000Z`).getUTCDay() + 6) % 7
}

export function weekStart(date: string): string { return addDaysISO(date, -weekdayIndex(date)) }

export function daysInMonth(date: string): number {
  const [y, m] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`
export const monthEnd = (date: string) => `${date.slice(0, 7)}-${String(daysInMonth(date)).padStart(2, '0')}`

export type DayPoint = { date: string; kcal: number; status: DayStatus }

function dayPoint(date: string, byDay: Record<string, number>, goal: number, tol: number, today: string): DayPoint {
  if (date > today) return { date, kcal: 0, status: 'future' }
  const kcal = byDay[date] ?? 0
  return { date, kcal, status: intakeStatus(kcal, goal, tol) }
}

function summarize(days: DayPoint[], target: number) {
  const elapsed = days.filter(d => d.status !== 'future')
  const totalKcal = elapsed.reduce((s, d) => s + d.kcal, 0)
  const loggedDays = elapsed.filter(d => d.kcal > 0).length
  return {
    totalKcal,
    loggedDays,
    elapsedDays: elapsed.length,
    avgKcal: loggedDays ? Math.round(totalKcal / loggedDays) : 0,
    targetKcal: target,
  }
}

export function buildWeekly(date: string, byDay: Record<string, number>, goal: number, tol: number, today: string) {
  const start = weekStart(date)
  const days = Array.from({ length: 7 }, (_, i) => dayPoint(addDaysISO(start, i), byDay, goal, tol, today))
  return { start, end: addDaysISO(start, 6), days, ...summarize(days, goal * 7) }
}

export type WeekPoint = { start: string; kcal: number; status: DayStatus; isCurrent: boolean; isFuture: boolean }

/** Rentang tanggal yang perlu dibaca dari DB untuk periode bulanan (7 minggu terakhir ikut tercakup). */
export function monthlyFetchRange(date: string) {
  const lastWeekStart = weekStart(monthEnd(date))
  return { from: addDaysISO(lastWeekStart, -6 * 7), to: addDaysISO(lastWeekStart, 6) }
}

export function buildMonthly(date: string, byDay: Record<string, number>, goal: number, tol: number, today: string) {
  const first = monthStart(date)
  const n = daysInMonth(date)
  const days = Array.from({ length: n }, (_, i) => dayPoint(addDaysISO(first, i), byDay, goal, tol, today))

  // 7 minggu Senin–Minggu yang berakhir di minggu yang memuat tanggal terakhir bulan itu.
  const lastWeekStart = weekStart(monthEnd(date))
  const weeks: WeekPoint[] = Array.from({ length: 7 }, (_, i) => {
    const start = addDaysISO(lastWeekStart, (i - 6) * 7)
    const isFuture = start > today
    const isCurrent = !isFuture && today <= addDaysISO(start, 6)
    let kcal = 0
    if (!isFuture) for (let d = 0; d < 7; d++) { const day = addDaysISO(start, d); if (day <= today) kcal += byDay[day] ?? 0 }
    return { start, kcal, isCurrent, isFuture, status: isFuture ? 'future' : intakeStatus(kcal, goal * 7, tol) }
  })
  return { start: first, end: monthEnd(date), daysInMonth: n, days, weeks, ...summarize(days, goal * n) }
}

/** Selisih rata-rata terbakar − asupan. ≥ 0 → "di bawah rata-rata", < 0 → "di atas rata-rata". */
export function burnInsight(burnKcal: number, intakeKcal: number) {
  const diff = burnKcal - intakeKcal
  return { diff: Math.abs(diff), direction: diff >= 0 ? 'below' as const : 'above' as const }
}

/** Makro "sesuai" bila |Σ(gram × kkal/g) − target| ≤ maks(50, tolPct% × target). */
export function macroMatches(proteinG: number, carbsG: number, fatG: number, targetKcal: number, tolPct: number) {
  const total = proteinG * 4 + carbsG * 4 + fatG * 9
  return { total, diff: total - targetKcal, ok: Math.abs(total - targetKcal) <= Math.max(50, targetKcal * tolPct / 100) }
}

// ── Revamp Progres: jendela 6 hari, 4 minggu, 12 bulan ──────────────────────────

/** Nilai di atas OUTLIER_X × target dianggap pencilan (app memotong batangnya dan memberi tanda ⚠). */
export const OUTLIER_X = 3
export const isOutlier = (kcal: number, target: number) => kcal > 0 && kcal > target * OUTLIER_X

/** Hari terakhir jendela: default `today`, tidak boleh lebih dari `today`. */
export function clampEnd(end: string | null | undefined, today: string): string {
  return end && end <= today ? end : today
}

/** Jendela harian 6 hari (end-5 … end). Gratis: hanya `end` (1 titik). */
export function buildDailyWindow(end: string, byDay: Record<string, number>, goal: number, tol: number, today: string, full: boolean) {
  const n = full ? 6 : 1
  const days: DayPoint[] = Array.from({ length: n }, (_, i) => dayPoint(addDaysISO(end, i - (n - 1)), byDay, goal, tol, today))
  // Rata-rata & "sesuai target" dari 5 hari sebelum `end`, hanya hari tercatat.
  let past5: { avgKcal: number; onTargetDays: number; loggedDays: number } | null = null
  if (full) {
    const prev = days.slice(0, 5).filter(d => d.kcal > 0)
    past5 = {
      avgKcal: prev.length ? Math.round(prev.reduce((s, d) => s + d.kcal, 0) / prev.length) : 0,
      onTargetDays: prev.filter(d => d.status === 'on').length,
      loggedDays: prev.length,
    }
  }
  return { days, past5 }
}

export type WeekPoint4 = {
  start: string; end: string
  kcal: number
  targetKcal: number
  loggedDays: number; elapsedDays: number
  status: DayStatus
  isCurrent: boolean
  hasOutlierDay: boolean
}

/** Tanggal awal data yang dibutuhkan untuk jendela 4 minggu yang berakhir di minggu yang memuat `end`. */
export function weeks4Range(end: string) {
  const lastStart = weekStart(end)
  return { from: addDaysISO(lastStart, -21), to: addDaysISO(lastStart, 6) }
}

/** 4 minggu Senin–Minggu terakhir. Ringkasan hanya dari minggu yang SUDAH selesai dan punya catatan. */
export function buildWeeks4(end: string, byDay: Record<string, number>, goal: number, tol: number, today: string) {
  const lastStart = weekStart(end)
  const target = goal * 7
  const weeks: WeekPoint4[] = Array.from({ length: 4 }, (_, i) => {
    const start = addDaysISO(lastStart, (i - 3) * 7)
    const wEnd = addDaysISO(start, 6)
    const isCurrent = today >= start && today <= wEnd
    let kcal = 0, logged = 0, elapsed = 0, outlier = false
    for (let d = 0; d < 7; d++) {
      const day = addDaysISO(start, d)
      if (day > today) continue
      elapsed++
      const v = byDay[day] ?? 0
      kcal += v
      if (v > 0) logged++
      if (isOutlier(v, goal)) outlier = true
    }
    return { start, end: wEnd, kcal, targetKcal: target, loggedDays: logged, elapsedDays: elapsed, status: elapsed === 0 ? 'future' : intakeStatus(kcal, target, tol), isCurrent, hasOutlierDay: outlier }
  })
  const done = weeks.filter(w => !w.isCurrent && w.elapsedDays > 0 && w.kcal > 0)
  const summary4 = {
    avgKcal: done.length ? Math.round(done.reduce((s, w) => s + w.kcal, 0) / done.length) : 0,
    onTargetWeeks: done.filter(w => w.status === 'on').length,
    fullWeeks: done.length,
  }
  return { weeks, summary4 }
}

export type MonthPoint = {
  month: string
  kcal: number
  targetKcal: number
  pct: number
  loggedDays: number
  daysInMonth: number
  status: DayStatus
  isCurrent: boolean
}

/** 12 bulan Jan–Des pada `year`. Bulan berjalan: target = target harian × hari yang sudah lewat (termasuk hari ini). */
export function buildYearMonths(year: number, byDay: Record<string, number>, goal: number, tol: number, today: string) {
  const months: MonthPoint[] = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`
    const first = `${key}-01`
    const dim = daysInMonth(first)
    const isFuture = first > today
    const isCurrent = !isFuture && today <= `${key}-${String(dim).padStart(2, '0')}`
    const elapsed = isFuture ? 0 : isCurrent ? Number(today.slice(8)) : dim
    let kcal = 0, logged = 0
    for (let d = 1; d <= elapsed; d++) {
      const v = byDay[`${key}-${String(d).padStart(2, '0')}`] ?? 0
      kcal += v
      if (v > 0) logged++
    }
    const targetKcal = goal * elapsed
    const pct = kcal > 0 && targetKcal > 0 ? Math.round((kcal / targetKcal) * 100) : 0
    return {
      month: key, kcal, targetKcal, pct, loggedDays: logged, daysInMonth: dim, isCurrent,
      status: isFuture ? 'future' : intakeStatus(kcal, targetKcal, tol),
    }
  })
  const done = months.filter(m => !m.isCurrent && m.status !== 'future' && m.kcal > 0)
  const yearSummary = {
    avgPct: done.length ? Math.round(done.reduce((s, m) => s + m.pct, 0) / done.length) : 0,
    onTargetMonths: done.filter(m => m.status === 'on').length,
    fullMonths: done.length,
  }
  return { months, year: yearSummary }
}
