import { applyPremiumFloor } from '@/lib/premiumQuota'
import { getGoalsConfig } from '@/lib/goalsConfig.server'
import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { meals, dailyUsage } from '@/drizzle/schema'
import { verifyToken, extractToken } from '@/lib/auth'
import { getGlobalLimit } from '@/lib/admin'
import { computeEffectiveLimit } from '@/lib/limitLedger'
import { checkLoggedAtChange } from '@/lib/mealDate'
import { ok, err, setCors, todayISO, wibDateISO, wibDayStart, wibDayEnd, addDaysISO, isDateISO, isUuid } from '@/lib/utils'
import { eq, and, desc, count, gte, lte } from 'drizzle-orm'
import { checkImageDataUrl } from '@/lib/imageUpload'
import { createKeyedLimit } from '@/lib/rateLimiter'
import { liveMeal } from '@/lib/mealQuery'
import { carryImageSource } from '@/lib/analysisPrompt'
import { resolveGoal } from '@/lib/goals.server'
import { weekStart } from '@/lib/statsCalc'
import { dayWindow, groupByWibDay, sumMeals, DAYS_PER_PAGE, isRetakeable } from '@/lib/historyDays'
import { parseWebClient } from '@/lib/webClient'

type MealDish = { name: string }

// Penyimpanan manual tidak memakai kuota AI, jadi dibatasi sendiri supaya database tidak bisa dipenuhi.
const savesByUser = createKeyedLimit({ max: 100, windowMs: 24 * 60 * 60 * 1000 })

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

async function authUser(req: NextRequest) {
  const token = extractToken(req.headers.get('Authorization'))
  if (!token) return null
  try {
    const p = await verifyToken(token)
    if (!p.userId) return null
    return p as { userId: string; username: string; role: string }
  } catch { return null }
}

export async function GET(req: NextRequest) {
  const user = await authUser(req)
  if (!user) return err('Token tidak valid', 401)

  const action = req.nextUrl.searchParams.get('action') || 'list'

  if (action === 'list') {
    const page    = Math.max(1, parseInt(req.nextUrl.searchParams.get('page') || '1') || 1)
    const perPage = Math.min(50, Math.max(1, parseInt(req.nextUrl.searchParams.get('per_page') || '10') || 10))
    const offset  = (page - 1) * perPage
    const dateParam = req.nextUrl.searchParams.get('date')
    const daysParam = req.nextUrl.searchParams.get('days')

    const conditions = [eq(meals.userId, user.userId), liveMeal]
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      const dayStart = wibDayStart(dateParam)
      const dayEnd   = wibDayEnd(dateParam)
      conditions.push(gte(meals.loggedAt, dayStart))
      conditions.push(lte(meals.loggedAt, dayEnd))
    } else if (daysParam && /^\d+$/.test(daysParam) && parseInt(daysParam) > 0) {
      // Rolling window ending today, e.g. days=10 -> today and the 9 days before it.
      const windowStart = wibDayStart(addDaysISO(todayISO(), -(parseInt(daysParam) - 1)))
      conditions.push(gte(meals.loggedAt, windowStart))
    }

    const whereClause = conditions.length === 1 ? conditions[0] : and(...conditions)

    const list = await db.select().from(meals)
      .where(whereClause)
      .orderBy(desc(meals.loggedAt))
      .limit(perPage)
      .offset(offset)

    const [{ c }] = await db.select({ c: count() }).from(meals).where(whereClause)

    return ok({ meals: list, total: c, page, perPage, totalPages: Math.ceil(c / perPage) })
  }

  // Kartu Riwayat 2.0: satu hari, target, dan penanda Senin-Minggu (tanpa angka hari lain: itu milik Premium).
  if (action === 'day') {
    const today = todayISO()
    const date  = req.nextUrl.searchParams.get('date') || today
    if (!isDateISO(date)) return err('Tanggal tidak valid')
    const monday = weekStart(date)
    const sunday = addDaysISO(monday, 6)

    const [list, weekRows, cfg] = await Promise.all([
      db.select().from(meals)
        .where(and(eq(meals.userId, user.userId), liveMeal, gte(meals.loggedAt, wibDayStart(date)), lte(meals.loggedAt, wibDayEnd(date))))
        .orderBy(desc(meals.loggedAt)),
      db.select({ loggedAt: meals.loggedAt }).from(meals)
        .where(and(eq(meals.userId, user.userId), liveMeal, gte(meals.loggedAt, wibDayStart(monday)), lte(meals.loggedAt, wibDayEnd(sunday)))),
      getGoalsConfig(),
    ])
    const logged = new Set(weekRows.map(r => wibDateISO(r.loggedAt)))

    return ok({
      date,
      meals: list,
      summary: sumMeals(list),
      targetKcal: cfg.enabled ? (await resolveGoal(user.userId, cfg)).kcal : null,
      week: Array.from({ length: 7 }, (_, i) => {
        const d = addDaysISO(monday, i)
        return { date: d, logged: logged.has(d) }
      }),
    })
  }

  // Riwayat beberapa hari, dikelompokkan per tanggal WIB; paging per tanggal yang ada catatannya.
  if (action === 'days') {
    const { from, page } = dayWindow(req.nextUrl.searchParams.get('days'), req.nextUrl.searchParams.get('page'), todayISO())
    const inWindow = and(eq(meals.userId, user.userId), liveMeal, gte(meals.loggedAt, wibDayStart(from)))

    const stamps = await db.select({ loggedAt: meals.loggedAt }).from(meals).where(inWindow).orderBy(desc(meals.loggedAt))
    const dates = [...new Set(stamps.map(r => wibDateISO(r.loggedAt)))].sort().reverse()
    const pageDates = dates.slice((page - 1) * DAYS_PER_PAGE, page * DAYS_PER_PAGE)

    const list = pageDates.length
      ? await db.select().from(meals)
          .where(and(
            eq(meals.userId, user.userId), liveMeal,
            gte(meals.loggedAt, wibDayStart(pageDates[pageDates.length - 1])),
            lte(meals.loggedAt, wibDayEnd(pageDates[0])),
          ))
          .orderBy(desc(meals.loggedAt))
      : []

    return ok({
      days: groupByWibDay(list),
      page,
      totalPages: Math.ceil(dates.length / DAYS_PER_PAGE),
      totalDays: dates.length,
    })
  }

  if (action === 'today') {
    const today = todayISO()
    const todayMeals = await db.select().from(meals)
      .where(and(eq(meals.userId, user.userId), liveMeal))
      .orderBy(desc(meals.loggedAt))

    const filtered = todayMeals.filter(m =>
      wibDateISO(m.loggedAt) === today
    )

    const totalCals    = filtered.reduce((s, m) => s + m.totalCalories, 0)
    const totalProtein = filtered.reduce((s, m) => s + parseFloat(String(m.totalProtein)), 0)
    const totalCarbs   = filtered.reduce((s, m) => s + parseFloat(String(m.totalCarbs)), 0)
    const totalFat     = filtered.reduce((s, m) => s + parseFloat(String(m.totalFat)), 0)

    const [usage] = await db.select().from(dailyUsage)
      .where(and(eq(dailyUsage.userId, user.userId), eq(dailyUsage.date, today))).limit(1)

    const { users } = await import('@/drizzle/schema')
    const { eq: eqOp } = await import('drizzle-orm')
    const [userData] = await db.select({ dailyLimit: users.dailyLimit, premiumUntil: users.premiumUntil }).from(users)
      .where(eqOp(users.id, user.userId)).limit(1)

    const globalLimit = await getGlobalLimit()
    const floor       = applyPremiumFloor(userData?.dailyLimit ?? globalLimit, userData?.premiumUntil, (await getGoalsConfig()).premiumSale.premiumDailyQuota)
    const userLimit   = await computeEffectiveLimit(user.userId, floor)

    return ok({
      meals: filtered,
      summary: { totalCalories: totalCals, totalProtein, totalCarbs, totalFat },
      usage: {
        used: usage?.count ?? 0,
        limit: userLimit,
        remaining: Math.max(0, userLimit - (usage?.count ?? 0)),
      },
    })
  }

  if (action === 'delete') {
    const id = req.nextUrl.searchParams.get('id')
    if (!id) return err('Meal ID diperlukan')
    const [meal] = await db.select().from(meals)
      .where(and(eq(meals.id, id), eq(meals.userId, user.userId), liveMeal)).limit(1)
    if (!meal) return err('Data tidak ditemukan', 404)
    await db.update(meals).set({ deletedAt: new Date() }).where(eq(meals.id, id))
    return ok({ message: 'Data berhasil dihapus' })
  }

  return err('Action tidak dikenal')
}

export async function DELETE(req: NextRequest) {
  const user = await authUser(req)
  if (!user) return err('Token tidak valid', 401)
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return err('Meal ID diperlukan')
  const [meal] = await db.select().from(meals)
    .where(and(eq(meals.id, id), eq(meals.userId, user.userId), liveMeal)).limit(1)
  if (!meal) return err('Data tidak ditemukan', 404)
  await db.update(meals).set({ deletedAt: new Date() }).where(eq(meals.id, id))
  return ok({ message: 'Data berhasil dihapus' })
}

const ALLOWED_CLIENT_SOURCES = new Set(['app-ios', 'app-android'])

// Same window as the dedup check in POST /api/analyze — a defense-in-depth
// backstop so that even if two analyze calls both slip through for one
// capture (e.g. frontend guard bypassed), they don't land as two separate
// history rows. Keyed on the hash of the analyzed image, so a deliberate
// re-photograph (different bytes) never collides with an earlier entry.
const HISTORY_DEDUP_WINDOW_MS = 60_000

export async function POST(req: NextRequest) {
  const user = await authUser(req)
  if (!user) return err('Token tidak valid', 401)

  const body = await req.json()
  const { analysis, imageDataUrl, source, imageHash, loggedAt, replacesId } = body

  if (!analysis) return err('Data analisa diperlukan')

  // A caller-supplied loggedAt means this is a backdated save — a draft finally
  // re-analyzed, or a save retried after the first upload attempt failed — so the
  // real gap since the original attempt can be well past the usual 60s dedup
  // window. Widen the dedup match to "ever" (same user + image) in that case
  // instead of narrowing the protection right when retries make it matter most.
  const explicitLoggedAt = typeof loggedAt === 'string' && !isNaN(new Date(loggedAt).getTime())

  if (imageDataUrl) {
    const badImage = checkImageDataUrl(imageDataUrl)
    if (badImage) return err(badImage)
  }

  const replacing = replacesId !== undefined && replacesId !== null && replacesId !== ''

  if (imageHash) {
    const dedupConditions = [eq(meals.userId, user.userId), eq(meals.imageHash, imageHash), liveMeal]
    // Foto ulang yang dikirim dua kali: yang lama sudah ditimpa, jadi balas simpanan pertama kapan pun itu.
    if (!explicitLoggedAt && !replacing) {
      dedupConditions.push(gte(meals.loggedAt, new Date(Date.now() - HISTORY_DEDUP_WINDOW_MS)))
    }
    const [recent] = await db.select().from(meals)
      .where(and(...dedupConditions))
      .orderBy(desc(meals.loggedAt))
      .limit(1)

    if (recent) {
      console.info(`[history] Duplicate save from user ${user.userId}, returning existing meal ${recent.id}`)
      return ok({ meal: recent })
    }
  }

  const values: typeof meals.$inferInsert = {
    userId:        user.userId,
    dishNames:     analysis.dishes?.map((d: MealDish) => d.name) ?? [],
    totalCalories: Math.round(analysis.total?.calories ?? 0),
    totalProtein:  String(analysis.total?.protein ?? 0),
    totalCarbs:    String(analysis.total?.carbs ?? 0),
    totalFat:      String(analysis.total?.fat ?? 0),
    imageUrl:      imageDataUrl ?? null,
    imageHash:     imageHash ?? null,
    rawAnalysis:   analysis,
  }
  if (ALLOWED_CLIENT_SOURCES.has(source)) {
    values.source = source
  } else {
    const web = parseWebClient(req.headers.get('user-agent'))
    if (web) {
      values.webOs      = web.os
      values.webBrowser = web.browser
    }
  }
  if (explicitLoggedAt) {
    const parsed = new Date(loggedAt)
    // Guard against a wildly-wrong device clock claiming a future capture time.
    if (parsed.getTime() <= Date.now() + 5 * 60 * 1000) {
      values.loggedAt = parsed
      // Backdated save (draft saved later / retry): the original scan time is the capture time, so the
      // 24h date-edit window counts from it. Otherwise scanned_at defaults to now.
      values.scannedAt = parsed
    }
  }

  if (!savesByUser(user.userId)) return err('Terlalu banyak simpanan hari ini. Coba lagi besok.', 429)

  if (!replacing) {
    const [meal] = await db.insert(meals).values(values).returning()
    return ok({ meal })
  }

  const notRetakeable = () => err('Catatan ini tidak bisa diganti dengan foto ulang', 400, 'not_retakeable')
  if (!isUuid(replacesId)) return notRetakeable()
  const [old] = await db.select().from(meals)
    .where(and(eq(meals.id, replacesId), eq(meals.userId, user.userId), liveMeal)).limit(1)
  if (!old || !isRetakeable(old.rawAnalysis)) return notRetakeable()

  // Tetap di tanggal yang sama. scanned_at ikut yang lama supaya batas 24 jam ubah tanggal tidak diperpanjang.
  values.loggedAt  = old.loggedAt
  values.scannedAt = old.scannedAt

  const meal = await db.transaction(async tx => {
    const [created] = await tx.insert(meals).values(values).returning()
    await tx.update(meals).set({ deletedAt: new Date(), replacedBy: created.id })
      .where(and(eq(meals.id, old.id), eq(meals.userId, user.userId), liveMeal))
    return created
  })

  return ok({ meal })
}

export async function PATCH(req: NextRequest) {
  const user = await authUser(req)
  if (!user) return err('Token tidak valid', 401)

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return err('Meal ID diperlukan')

  const body = await req.json()
  const { analysis, loggedAt } = body
  const hasAnalysis = !!analysis
  const hasLoggedAt = loggedAt !== undefined
  if (!hasAnalysis && !hasLoggedAt) return err('Data analisa atau tanggal diperlukan')

  const [existing] = await db.select().from(meals)
    .where(and(eq(meals.id, id), eq(meals.userId, user.userId), liveMeal)).limit(1)
  if (!existing) return err('Data tidak ditemukan', 404)

  const changes: Partial<typeof meals.$inferInsert> = {}

  if (hasLoggedAt) {
    const check = checkLoggedAtChange({ loggedAt, scannedAt: new Date(existing.scannedAt) })
    if (!check.ok) return err(check.error, check.status, check.code)
    changes.loggedAt = check.date
  }

  if (hasAnalysis) {
    changes.dishNames     = analysis.dishes?.map((d: MealDish) => d.name) ?? []
    changes.totalCalories = Math.round(analysis.total?.calories ?? 0)
    changes.totalProtein  = String(analysis.total?.protein ?? 0)
    changes.totalCarbs    = String(analysis.total?.carbs ?? 0)
    changes.totalFat      = String(analysis.total?.fat ?? 0)
    changes.rawAnalysis   = carryImageSource(analysis, existing.rawAnalysis)
  }

  const [updated] = await db.update(meals).set(changes)
    .where(and(eq(meals.id, id), eq(meals.userId, user.userId), liveMeal))
    .returning()

  return ok({ meal: updated })
}
