/** Aturan murni untuk Riwayat 2.0 (ringkasan harian, daftar per tanggal, foto ulang). */
import { addDaysISO, wibDateISO } from '@/lib/utils'

export const DAYS_PER_PAGE = 3
const DEFAULT_DAYS = 10
const MAX_DAYS = 31
const RETAKEABLE_SOURCES = new Set(['screenshot', 'screen_photo', 'printed_image'])

type Totals = { totalCalories: number; totalProtein: string | number; totalCarbs: string | number; totalFat: string | number }

export function sumMeals(list: Totals[]) {
  const sum = (pick: (m: Totals) => string | number) => Math.round(list.reduce((s, m) => s + Number(pick(m)), 0) * 100) / 100
  return {
    totalCalories: sum(m => m.totalCalories),
    totalProtein: sum(m => m.totalProtein),
    totalCarbs: sum(m => m.totalCarbs),
    totalFat: sum(m => m.totalFat),
  }
}

/** `days` hari terakhir termasuk hari ini (WIB). */
export function dayWindow(daysParam: string | null, pageParam: string | null, today: string) {
  const days = Math.min(MAX_DAYS, Math.max(1, parseInt(daysParam ?? '', 10) || DEFAULT_DAYS))
  const page = Math.max(1, parseInt(pageParam ?? '', 10) || 1)
  return { days, page, from: addDaysISO(today, -(days - 1)) }
}

/** `list` sudah urut terbaru dulu. */
export function groupByWibDay<T extends Totals & { loggedAt: Date | string }>(list: T[]) {
  const byDay = new Map<string, T[]>()
  for (const meal of list) {
    const date = wibDateISO(meal.loggedAt)
    const bucket = byDay.get(date)
    if (bucket) bucket.push(meal)
    else byDay.set(date, [meal])
  }
  return [...byDay].map(([date, meals]) => ({ date, count: meals.length, totalCalories: sumMeals(meals).totalCalories, meals }))
}

/** Hanya foto yang ditandai (bukan foto langsung) yang boleh ditimpa lewat "Foto ulang". */
export function isRetakeable(rawAnalysis: unknown): boolean {
  const source = (rawAnalysis as { imageSource?: unknown } | null)?.imageSource
  return typeof source === 'string' && RETAKEABLE_SOURCES.has(source)
}
