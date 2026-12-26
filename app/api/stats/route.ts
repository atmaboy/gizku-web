/**
 * Progres nutrisi & target (app mobile). Semua batas hari memakai WIB dan hanya meal yang belum dihapus (liveMeal).
 *   GET ?action=config
 *   GET ?action=summary&period=daily|weekly|monthly&date=YYYY-MM-DD[&end=YYYY-MM-DD]
 */
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { users, meals } from '@/drizzle/schema'
import { liveMeal } from '@/lib/mealQuery'
import { verifyToken, extractToken } from '@/lib/auth'
import { ok, err, setCors, todayISO, wibDayStart, wibDayEnd, wibDateISO, addDaysISO } from '@/lib/utils'
import { and, eq, gte, lte, asc } from 'drizzle-orm'
import { getGoalsConfig } from '@/lib/goalsConfig.server'
import { FEATURE_KEYS, featureAccess, type FeatureKey } from '@/lib/goalsConfig'
import { isPremiumNow, resolveGoal } from '@/lib/goals.server'
import { burnFor, isValidISODate } from '@/lib/akg'
import { canBuy, catalogOf, fromPriceIdr, saleForApp } from '@/lib/premiumSale'
import {
  bucketByWibDay, buildDailyWindow, buildMonthly, buildWeeks4, buildWeekly, buildYearMonths, clampEnd, monthlyFetchRange, weeks4Range, weekStart,
} from '@/lib/statsCalc'

export const dynamic = 'force-dynamic'

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

async function authUser(req: NextRequest) {
  const token = extractToken(req.headers.get('Authorization'))
  if (!token) return null
  try {
    const p = await verifyToken(token)
    return p.userId ? (p as { userId: string; username: string; role: string }) : null
  } catch { return null }
}

const PERIOD_FEATURE: Record<string, FeatureKey> = { daily: 'daily', weekly: 'weekly', monthly: 'monthly' }

/** "HH:mm" WIB dari sebuah instan. */
const wibTime = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(11, 16)

export async function GET(req: NextRequest) {
  const user = await authUser(req)
  if (!user) return err('Token tidak valid', 401)

  const action = req.nextUrl.searchParams.get('action') || 'config'
  const cfg = await getGoalsConfig()

  const [u] = await db.select({
    premiumUntil: users.premiumUntil, gender: users.gender, birthDate: users.birthDate, email: users.email, emailVerifiedAt: users.emailVerifiedAt,
  }).from(users).where(eq(users.id, user.userId)).limit(1)
  if (!u) return err('User tidak ditemukan', 404)
  const isPremium = isPremiumNow(u.premiumUntil)

  if (action === 'config') {
    const features = Object.fromEntries(FEATURE_KEYS.map(k => [k, featureAccess(cfg, k, isPremium)]))
    const lang = req.nextUrl.searchParams.get('lang') === 'en' ? 'en' : 'id'
    return ok({
      enabled: cfg.enabled,
      allowEdit: cfg.allowEdit,
      isPremium,
      features,
      target: cfg.target,
      macroDefault: cfg.macroDefault,
      // `canBuy` sudah dihitung server per user + platform; app hanya memakai ini (nilai `mode` tak dikenal = 'soon').
      premiumSale: (() => {
        // Paket persetujuan (Trial) hanya untuk app yang mengenalnya (≥ 1.4.0).
        const sale = saleForApp(cfg.premiumSale, req.headers.get('x-app-version'))
        const allowed = canBuy(sale, { email: u.emailVerifiedAt ? u.email : null, platform: req.headers.get('x-app-platform') ?? req.nextUrl.searchParams.get('platform') })
        const catalog = catalogOf(sale, allowed)
        const trial = sale.plans.find(p => p.kind === 'approval' && p.active)
        return {
          mode: cfg.premiumSale.mode,
          canBuy: catalog !== 'none',
          catalog,
          copy: cfg.premiumSale.copy[lang],
          fromPriceIdr: fromPriceIdr(sale),
          trialDays: trial ? trial.duration.value : null,
          premiumDailyQuota: cfg.premiumSale.premiumDailyQuota,
        }
      })(),
      recCountPerTab: cfg.recCountPerTab,
    })
  }

  if (action === 'summary') {
    if (!cfg.enabled) return err('Fitur tidak aktif', 404, 'feature_disabled')

    const period = req.nextUrl.searchParams.get('period') || 'daily'
    const key = PERIOD_FEATURE[period]
    if (!key) return err('Periode tidak valid')
    const access = featureAccess(cfg, key, isPremium)
    if (!access.on) return err('Fitur tidak aktif', 404, 'feature_disabled')
    if (access.locked) return err('Fitur ini hanya untuk Premium', 403, 'premium_required')

    const today = todayISO()
    const dateParam = req.nextUrl.searchParams.get('date')
    const endParam = req.nextUrl.searchParams.get('end')
    if (dateParam && !isValidISODate(dateParam)) return err('Tanggal tidak valid')
    if (endParam && !isValidISODate(endParam)) return err('Tanggal tidak valid')

    const goal = await resolveGoal(user.userId, cfg)
    const burn = burnFor(u.gender, u.birthDate, today)
    const tol = cfg.target.tolerancePct

    const rows = (from: string, to: string) => db.select({
      loggedAt: meals.loggedAt, kcal: meals.totalCalories, dishNames: meals.dishNames,
      protein: meals.totalProtein, carbs: meals.totalCarbs, fat: meals.totalFat,
    }).from(meals)
      .where(and(eq(meals.userId, user.userId), liveMeal, gte(meals.loggedAt, wibDayStart(from)), lte(meals.loggedAt, wibDayEnd(to))))
      .orderBy(asc(meals.loggedAt))
    const toBucket = (list: { loggedAt: Date; kcal: number }[]) => bucketByWibDay(list.map(r => ({ loggedAt: r.loggedAt, kcal: r.kcal })))

    if (period === 'daily') {
      // Hari-hari sebelumnya = fitur dailyPast. Gratis hanya boleh melihat hari ini; angka hari lain TIDAK dikirim.
      const past = featureAccess(cfg, 'dailyPast', isPremium)
      const pastOpen = past.on && !past.locked
      const reqDate = dateParam ?? clampEnd(endParam, today)
      if (!pastOpen && past.locked && reqDate !== today) return err('Fitur ini hanya untuk Premium', 403, 'premium_required')
      const end = pastOpen ? clampEnd(endParam, today) : today
      let date = pastOpen ? (dateParam ?? end) : today
      // `date` harus di dalam jendela [end-5, end]; kalau tidak, pakai `end`.
      if (pastOpen && (date > end || date < addDaysISO(end, -5))) date = end

      const from = pastOpen ? addDaysISO(end, -5) : today
      const list = await rows(from, end)
      const onDate = list.filter(m => wibDateISO(m.loggedAt) === date)
      const sum = (f: 'protein' | 'carbs' | 'fat') => Math.round(onDate.reduce((s, m) => s + Number(m[f]), 0))
      const win = buildDailyWindow(end, toBucket(list), goal.kcal, tol, today, pastOpen)
      return ok({
        period, date, end, today, goal, burn,
        totalKcal: onDate.reduce((s, m) => s + m.kcal, 0),
        macros: { p: sum('protein'), c: sum('carbs'), f: sum('fat') },
        meals: onDate.map(m => ({ time: wibTime(m.loggedAt), name: m.dishNames.join(', '), kcal: m.kcal })),
        days: win.days,
        pastLocked: past.on && past.locked,
        past5: win.past5,
      })
    }

    if (period === 'weekly') {
      const end = clampEnd(endParam, today)
      const win = weeks4Range(end)
      let date = dateParam ?? end
      // Minggu terpilih harus ada di jendela 4 minggu; kalau tidak, pakai minggu `end`.
      if (weekStart(date) < win.from || weekStart(date) > weekStart(end)) date = end
      const byDay = toBucket(await rows(win.from, win.to))
      const r4 = buildWeeks4(end, byDay, goal.kcal, tol, today)
      // `end` di sini tetap milik detail minggu terpilih (field lama): jendela diketahui klien dari param `end`-nya sendiri.
      return ok({ period, date, today, goal, burn, ...buildWeekly(date, byDay, goal.kcal, tol, today), ...r4 })
    }

    // monthly: tahun mengikuti `date` (app hanya menampilkan tahun berjalan)
    const date = dateParam ?? today
    const year = Number(date.slice(0, 4))
    const range = monthlyFetchRange(date)
    const from = range.from < `${year}-01-01` ? range.from : `${year}-01-01`
    const to = range.to > `${year}-12-31` ? range.to : `${year}-12-31`
    const byDay = toBucket(await rows(from, to))
    return ok({ period, date, today, goal, burn, ...buildMonthly(date, byDay, goal.kcal, tol, today), ...buildYearMonths(year, byDay, goal.kcal, tol, today) })
  }

  return err('Action tidak dikenal')
}
