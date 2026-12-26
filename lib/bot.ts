/**
 * lib/bot.ts
 * Core Telegram bot logic using grammY.
 * Handles: /start, /help, /today, /link <token>, photo messages.
 *
 * Account Linking Flow:
 *   1. User visits gizku.com/settings → clicks "Hubungkan Telegram"
 *   2. Web calls POST /api/telegram/link → returns 6-char token (e.g. AB3X9Z)
 *   3. User sends "/link AB3X9Z" to bot (or uses deep-link t.me/bot?start=link_AB3X9Z)
 *   4. Bot calls GET /api/telegram/verify?token=AB3X9Z&tgId=...&firstName=...&username=...
 *   5. Verify endpoint links telegramUsers.userId = users.id and deletes token
 *   6. Bot confirms success; future photo analyses are saved to user's meal log
 *
 * Whitelist (dev/staging only):
 *   Set TELEGRAM_WHITELIST_ENABLED=true and TELEGRAM_WHITELIST_IDS=id1,id2
 *   in Vercel Preview environment to restrict bot access to specific Telegram
 *   user IDs. Has zero effect in production (when flag is not set).
 */

import { Bot, Context } from 'grammy'
import { db } from '@/lib/db'
import { getCfg } from '@/lib/admin'
import { isNonFoodRefundable } from '@/lib/quota'
import { checkMaintenance } from '@/lib/maintenance'
import { renderTelegramMaintenanceMessage } from '@/lib/telegramMaintenance'
import { telegramUsers, meals, users } from '@/drizzle/schema'
import { applyPremiumFloor } from '@/lib/premiumQuota'
import { getGoalsConfig } from '@/lib/goalsConfig.server'
import { liveMeal } from '@/lib/mealQuery'
import { eq, and, gte, lte, sql, lt } from 'drizzle-orm'
import Anthropic from '@anthropic-ai/sdk'
import { ANALYSIS_TOOLS, buildAnalysisPrompt, normalizeImageSource, sanitizeAiText } from '@/lib/analysisPrompt'
import { wibDateISO, wibDayStart, wibDayEnd } from '@/lib/utils'

// ─── Types ───────────────────────────────────────────────────────────────────

type AnthropicError = {
  status?: number
  error?: { type?: string }
  code?: string
  name?: string
}

type AnalysisResult = {
  dishes?: Array<{
    name: string
    portion?: string
    calories: number
    protein: number
    carbs: number
    fat: number
  }>
  total?: {
    calories: number
    protein: number
    carbs: number
    fat: number
  }
  notes?: string
  notesEn?: string
  healthScore?: number
  assessment?: string
  assessmentEn?: string
  imageSource?: string
  imageSourceReason?: string
}

// ─── Whitelist helper ─────────────────────────────────────────────────────────

/**
 * Returns true when whitelist mode is active AND the given Telegram user ID
 * is NOT in the allowed list.
 *
 * Whitelist is activated only when TELEGRAM_WHITELIST_ENABLED=true.
 * TELEGRAM_WHITELIST_IDS is a comma-separated list of numeric Telegram user IDs.
 *
 * Example Vercel env (Preview only):
 *   TELEGRAM_WHITELIST_ENABLED=true
 *   TELEGRAM_WHITELIST_IDS=123456789,987654321
 */
function isBlockedByWhitelist(telegramUserId: number): boolean {
  const enabled = process.env.TELEGRAM_WHITELIST_ENABLED === 'true'
  if (!enabled) return false

  const raw = process.env.TELEGRAM_WHITELIST_IDS ?? ''
  const allowed = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)

  // If whitelist is enabled but empty, block everyone (safer default)
  if (allowed.length === 0) return true

  return !allowed.includes(telegramUserId)
}

/** Send a single friendly block message, then return. */
async function replyBlocked(ctx: Context): Promise<void> {
  await ctx.reply(
    '🚧 *Bot Gizku sedang dalam pengembangan.*\n\n' +
    'Saat ini hanya tester terpilih yang bisa menggunakan bot ini.\n' +
    'Pantau terus — fitur lengkap segera hadir! 🚀',
    { parse_mode: 'Markdown' },
  )
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

// Hari = WIB (UTC+7), sama dengan API (lib/utils.ts).
function todayISO(): string {
  return wibDateISO()
}

/** Akun Gizku yang nonaktif diperlakukan seperti belum terhubung; tautannya tetap ada kalau diaktifkan lagi. */
export async function getOrCreateTelegramUser(ctx: Context) {
  const row = await getOrCreateTelegramRow(ctx)
  if (!row.userId) return row
  const [account] = await db.select({ isActive: users.isActive }).from(users).where(eq(users.id, row.userId)).limit(1)
  return account?.isActive ? row : { ...row, userId: null }
}

/** Get or create a telegram_user row, reset daily count if it's a new day. */
async function getOrCreateTelegramRow(ctx: Context) {
  const tgId      = ctx.from!.id
  const username  = ctx.from?.username ?? null
  const firstName = ctx.from?.first_name ?? 'Teman'
  const today     = todayISO()

  const [existing] = await db
    .select()
    .from(telegramUsers)
    .where(eq(telegramUsers.telegramId, BigInt(tgId)))
    .limit(1)

  if (!existing) {
    const [created] = await db
      .insert(telegramUsers)
      .values({ telegramId: BigInt(tgId), username, firstName, dailyCount: 0, lastUsedDate: today })
      .returning()
    return created
  }

  if (existing.lastUsedDate !== today) {
    const [reset] = await db
      .update(telegramUsers)
      .set({ dailyCount: 0, lastUsedDate: today, updatedAt: new Date() })
      .where(eq(telegramUsers.telegramId, BigInt(tgId)))
      .returning()
    return reset
  }

  return existing
}

/** Retry Anthropic call with exponential backoff on 529 overloaded */
async function callWithRetry(
  fn: () => Promise<Anthropic.Message>,
  maxRetries = 3,
): Promise<Anthropic.Message> {
  let lastError: AnthropicError = {}
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (e) {
      lastError = e as AnthropicError
      const isOverloaded = lastError?.status === 529 || lastError?.error?.type === 'overloaded_error'
      if (!isOverloaded || attempt === maxRetries) throw e
      await new Promise((r) => setTimeout(r, Math.pow(2, attempt) * 1000))
    }
  }
  throw lastError
}

function isTemperatureUnsupported(e: unknown): boolean {
  // Match against the SDK's own top-level `message` (which embeds the full raw error
  // body as text, e.g. `400 {"type":"error","error":{"type":"invalid_request_error",
  // "message":"\`temperature\` is deprecated for this model."}}`) rather than trying to
  // drill into `.error` — Anthropic's SDK puts the *entire* response body there
  // (`{type, error: {type, message}}`), one level deeper than a flattened `{type,
  // message}` would suggest, so reading `.error.message` directly is always empty.
  const error = e as AnthropicError & { message?: string }
  return error?.status === 400 && /temperature/i.test(error?.message ?? '')
}

// Some models (e.g. extended-thinking-only models) reject a custom `temperature` —
// whichever model is configured via the admin panel, degrade gracefully instead of
// failing the whole analysis: drop `temperature` and retry once.
async function createAnalysisMessage(
  client: Anthropic,
  params: Anthropic.MessageCreateParamsNonStreaming,
): Promise<Anthropic.Message> {
  try {
    return await callWithRetry(() => client.messages.create(params))
  } catch (e) {
    if (!isTemperatureUnsupported(e) || params.temperature === undefined) throw e
    console.warn(`[bot] Model "${params.model}" rejected temperature, retrying without it`)
    const withoutTemperature = { ...params }
    delete withoutTemperature.temperature
    return await callWithRetry(() => client.messages.create(withoutTemperature))
  }
}

function formatAnalysisMessage(
  analysis: AnalysisResult,
  usage: { used: number; limit: number },
  ctaMessage: string,
): string {
  const { total, dishes, notes, healthScore, assessment } = analysis
  if (!total || !dishes) return '⚠️ Gagal membaca hasil analisa.'

  const dishLines = dishes
    .map((d) => `• *${d.name}*${d.portion ? ` (${d.portion})` : ''} — ${d.calories} kkal`)
    .join('\n')

  const scoreEmoji = !healthScore ? '' : healthScore >= 8 ? '🟢' : healthScore >= 5 ? '🟡' : '🔴'

  let msg = `🍽️ *Hasil Analisa Nutrisi*\n\n`
  msg += `${dishLines}\n\n`
  msg += `📊 *Total Nutrisi:*\n`
  msg += `🔥 Kalori: *${total.calories} kkal*\n`
  msg += `💪 Protein: *${total.protein}g*\n`
  msg += `🌾 Karbo: *${total.carbs}g*\n`
  msg += `🥑 Lemak: *${total.fat}g*\n`
  if (healthScore)  msg += `\n${scoreEmoji} *Health Score: ${healthScore}/10*\n`
  if (assessment)   msg += `\n💬 ${assessment}\n`
  if (notes)        msg += `\n📝 _${notes}_\n`
  msg += `\n📈 Analisa hari ini: *${usage.used}/${usage.limit}*\n`
  if (ctaMessage)   msg += `\n${ctaMessage}`

  return msg
}

// ─── Internal API helper ─────────────────────────────────────────────────────

async function callVerifyEndpoint(token: string, ctx: Context): Promise<
  { ok: boolean; alreadyLinked?: boolean } | { error: string; message?: string }
> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com'
  const secret  = process.env.TELEGRAM_WEBHOOK_SECRET ?? ''
  const params  = new URLSearchParams({
    token,
    tgId:      String(ctx.from!.id),
    firstName: ctx.from?.first_name ?? '',
    username:  ctx.from?.username  ?? '',
  })

  const res = await fetch(`${baseUrl}/api/telegram/verify?${params}`, {
    headers: { 'x-gizku-internal-secret': secret },
  })

  return res.json()
}

// ─── Bot Factory ─────────────────────────────────────────────────────────────

export function createBot(token: string): Bot {
  const bot = new Bot(token)

  // ── Whitelist middleware ─────────────────────────────────────────────────
  // Runs before every handler. When whitelist is active (staging/dev), only
  // allowed Telegram IDs can interact. Production is unaffected.
  bot.use(async (ctx, next) => {
    if (!ctx.from) return next()
    if (isBlockedByWhitelist(ctx.from.id)) {
      // Only reply to the very first interaction to avoid spamming the user
      // on every message. We reply on 'message' updates only (not callbacks etc).
      if (ctx.message) {
        try { await replyBlocked(ctx) } catch { /* silent */ }
      }
      // Do NOT call next() — block the rest of the handler chain
      return
    }
    return next()
  })

  // ── Maintenance ─────────────────────────────────────────────────────────
  // Saat Mode Maintenance aktif, semua perintah/foto dijawab pesan maintenance (bisa diedit di backoffice
  // Telegram Bot → "Pesan Maintenance") dan tidak diproses. Fail-open bila status tidak bisa dibaca.
  bot.use(async (ctx, next) => {
    let m: { enabled: boolean; title: string; description: string }
    try { m = await checkMaintenance() } catch { return next() }
    if (!m.enabled) return next()
    if (ctx.message) {
      try {
        let template: string | null = null
        try { template = await getCfg('telegram_maintenance_message') } catch {}
        await ctx.reply(renderTelegramMaintenanceMessage(template, m))
      } catch (e) { console.error('[bot] maintenance reply failed:', e) }
    }
    // Tidak memanggil next(): update tidak diproses saat maintenance.
  })

  // ── /start ──────────────────────────────────────────────────────────────
  bot.command('start', async (ctx) => {
    try {
      // Support deep-link: /start link_AB3X9Z (from t.me/bot?start=link_AB3X9Z)
      const param = ctx.match as string | undefined
      if (param?.startsWith('link_')) {
        const linkToken = param.slice(5).toUpperCase()
        await handleLinkToken(ctx, linkToken)
        return
      }

      let welcome: string | null = null
      try { welcome = await getCfg('telegram_welcome_message') } catch {}

      await ctx.reply(
        welcome ??
          'Halo! 👋 Selamat datang di *Gizku Bot*.\n\nKirim foto makananmu dan aku akan langsung analisa kandungan gizinya! 🥗\n\n' +
          '🔗 Ingin data tersimpan otomatis? Ketik */link* untuk menghubungkan akun Gizku-mu.\n\nKetik /help untuk panduan lengkap.',
        { parse_mode: 'Markdown' },
      )

      try { await getOrCreateTelegramUser(ctx) } catch {}
    } catch (e) {
      console.error('[bot] /start handler error:', e)
      try { await ctx.reply('Selamat datang di Gizku Bot! Kirim foto makananmu. 🥗') } catch {}
    }
  })

  // ── /help ───────────────────────────────────────────────────────────────
  bot.command('help', async (ctx) => {
    try {
      let help: string | null = null
      try { help = await getCfg('telegram_help_message') } catch {}

      await ctx.reply(
        help ??
          '📖 *Panduan Gizku Bot*\n\n' +
          '📸 *Analisa Makanan* — Kirim foto makananmu\n' +
          '📊 */today* — Ringkasan nutrisi hari ini\n' +
          '🔗 */link \<token\>* — Hubungkan akun Gizku-mu\n' +
          '🔓 */unlink* — Putuskan akun Gizku\n' +
          '❓ */help* — Tampilkan panduan ini\n\n' +
          '_Gizku menggunakan AI untuk menganalisa kandungan gizi makananmu secara otomatis._',
        { parse_mode: 'Markdown' },
      )
    } catch (e) {
      console.error('[bot] /help handler error:', e)
      try { await ctx.reply('Kirim foto makananmu untuk mendapatkan analisa nutrisi!') } catch {}
    }
  })

  // ── /today ──────────────────────────────────────────────────────────────
  bot.command('today', async (ctx) => {
    try {
      let tgUser
      try { tgUser = await getOrCreateTelegramUser(ctx) } catch (dbErr) {
        console.error('[bot] /today DB error:', dbErr)
        await ctx.reply('⚠️ Gagal mengambil data. Coba lagi nanti.')
        return
      }

      if (!tgUser.userId) {
        const botUsername = process.env.TELEGRAM_BOT_USERNAME ?? ''
        const appUrl      = process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com'
        await ctx.reply(
          '🔗 Akun Gizku-mu belum terhubung.\n\n' +
          `1. Login ke *${appUrl}/settings*\n` +
          '2. Klik *Hubungkan Telegram* untuk mendapatkan kode\n' +
          '3. Kirim */link \<kode\>* ke sini\n\n' +
          `Atau langsung klik: ${botUsername ? `t.me/${botUsername}` : 'lihat instruksi di website'}`,
          { parse_mode: 'Markdown' },
        )
        return
      }

      const today      = todayISO()
      const startOfDay = wibDayStart(today).toISOString()
      const endOfDay   = wibDayEnd(today).toISOString()

      const todayMeals = await db
        .select()
        .from(meals)
        .where(
          and(
            eq(meals.userId, tgUser.userId),
            liveMeal,
            gte(meals.loggedAt, new Date(startOfDay)),
            lte(meals.loggedAt, new Date(endOfDay)),
          ),
        )

      if (todayMeals.length === 0) {
        await ctx.reply('📭 Belum ada makanan yang tercatat hari ini. Kirim foto makananmu! 📸')
        return
      }

      const totalCal  = todayMeals.reduce((s, m) => s + m.totalCalories, 0)
      const totalProt = todayMeals.reduce((s, m) => s + parseFloat(m.totalProtein), 0)
      const totalCarb = todayMeals.reduce((s, m) => s + parseFloat(m.totalCarbs), 0)
      const totalFat  = todayMeals.reduce((s, m) => s + parseFloat(m.totalFat), 0)

      const mealLines = todayMeals.map((m) => `• ${m.dishNames.join(', ')} — ${m.totalCalories} kkal`).join('\n')
      const appUrl    = process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com'

      const msg =
        `📊 *Ringkasan Nutrisi Hari Ini*\n\n` +
        `${mealLines}\n\n` +
        `🔥 Total Kalori: *${totalCal} kkal*\n` +
        `💪 Protein: *${totalProt.toFixed(1)}g*\n` +
        `🌾 Karbo: *${totalCarb.toFixed(1)}g*\n` +
        `🥑 Lemak: *${totalFat.toFixed(1)}g*\n\n` +
        `📱 Detail lengkap: ${appUrl}`

      await ctx.reply(msg, { parse_mode: 'Markdown' })
    } catch (e) {
      console.error('[bot] /today handler error:', e)
      try { await ctx.reply('⚠️ Gagal mengambil data. Coba lagi nanti.') } catch {}
    }
  })

  // ── /link <token> ────────────────────────────────────────────────────────
  bot.command('link', async (ctx) => {
    const param = (ctx.match as string | undefined)?.trim().toUpperCase()

    if (!param) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com'
      await ctx.reply(
        '🔗 *Cara Menghubungkan Akun Gizku*\n\n' +
        `1. Login ke *${appUrl}/settings*\n` +
        '2. Klik *"Hubungkan Telegram"*\n' +
        '3. Salin kode 6 karakter yang muncul\n' +
        '4. Kirim: */link \<kode\>* ke sini\n\n' +
        '_Kode berlaku 15 menit._',
        { parse_mode: 'Markdown' },
      )
      return
    }

    await handleLinkToken(ctx, param)
  })

  // ── /unlink ──────────────────────────────────────────────────────────────
  bot.command('unlink', async (ctx) => {
    try {
      const [tgUser] = await db
        .select()
        .from(telegramUsers)
        .where(eq(telegramUsers.telegramId, BigInt(ctx.from!.id)))
        .limit(1)

      if (!tgUser || !tgUser.userId) {
        await ctx.reply('ℹ️ Akun Gizku-mu belum terhubung.')
        return
      }

      await db
        .update(telegramUsers)
        .set({ userId: null, updatedAt: new Date() })
        .where(eq(telegramUsers.telegramId, BigInt(ctx.from!.id)))

      await ctx.reply(
        '✅ Akun Gizku berhasil diputus dari Telegram.\n\n' +
        'Data analisa Telegram tidak lagi tersimpan ke akun Gizku-mu.\n' +
        'Ketik /link untuk menghubungkan kembali.',
      )
    } catch (e) {
      console.error('[bot] /unlink error:', e)
      await ctx.reply('⚠️ Gagal memutus akun. Coba lagi nanti.')
    }
  })

  // ── Photo handler ────────────────────────────────────────────────────────
  bot.on('message:photo', async (ctx) => {
    ctx.replyWithChatAction('upload_photo').catch(() => {})

    let tgUser
    try {
      tgUser = await getOrCreateTelegramUser(ctx)
    } catch (dbErr) {
      console.error('[bot] photo handler DB error:', dbErr)
      await ctx.reply('⚠️ Gagal memverifikasi pengguna. Coba lagi nanti.')
      return
    }

    // Daily limit — linked users get higher limit
    let limit = 3
    try {
      const key = tgUser.userId ? 'telegram_linked_daily_limit' : 'telegram_free_daily_limit'
      const limitRaw = await getCfg(key)
      limit = parseInt(limitRaw ?? (tgUser.userId ? '10' : '3'), 10)
      // Premium aktif: kuota Premium menjadi lantai (tidak pernah menurunkan limit yang lebih tinggi).
      if (tgUser.userId) {
        const [u] = await db.select({ premiumUntil: users.premiumUntil }).from(users).where(eq(users.id, tgUser.userId)).limit(1)
        limit = applyPremiumFloor(limit, u?.premiumUntil, (await getGoalsConfig()).premiumSale.premiumDailyQuota)
      }
    } catch {}

    if (tgUser.dailyCount >= limit) {
      let limitMsg: string | null = null
      try { limitMsg = await getCfg('telegram_limit_reached_message') } catch {}
      const msg = (limitMsg ?? '⚠️ Batas analisa harianmu sudah tercapai ({used}/{limit}).\n\n🔗 Hubungkan akun Gizku untuk kuota lebih besar!')
        .replace('{used}', String(tgUser.dailyCount))
        .replace('{limit}', String(limit))
      await ctx.reply(msg, { parse_mode: 'Markdown' })
      return
    }

    // Jatah dipesan sebelum memanggil AI, supaya kiriman bersamaan tidak melewati batas.
    const today  = todayISO()
    const tgId   = BigInt(ctx.from!.id)
    let newCount = 0
    let reserved = false
    const refund = async () => {
      if (!reserved) return
      reserved = false
      try {
        await db.update(telegramUsers)
          .set({ dailyCount: sql`greatest(${telegramUsers.dailyCount} - 1, 0)` })
          .where(and(eq(telegramUsers.telegramId, tgId), eq(telegramUsers.lastUsedDate, today)))
      } catch (dbErr) {
        console.error('[bot] gagal mengembalikan jatah:', dbErr)
      }
    }
    const refundIfFree = async () => { if (isNonFoodRefundable(`tg:${tgId}`, today)) await refund() }

    try {
      const photos   = ctx.message.photo
      const photo    = photos[photos.length - 1]
      const fileInfo = await ctx.api.getFile(photo.file_id)
      const fileUrl  = `https://api.telegram.org/file/bot${token}/${fileInfo.file_path}`

      const imgRes    = await fetch(fileUrl)
      const imgBuf    = await imgRes.arrayBuffer()
      const imgBase64 = Buffer.from(imgBuf).toString('base64')
      const mimeType  = 'image/jpeg'

      let apiKey: string | null = process.env.ANTHROPIC_API_KEY ?? null
      let modelId = 'claude-sonnet-5'
      try {
        const cfgKey = await getCfg('anthropic_api_key')
        if (cfgKey) apiKey = cfgKey
        const cfgModel = await getCfg('anthropic_model')
        if (cfgModel) modelId = cfgModel
      } catch {}
      console.info(`[bot] Using model "${modelId}"`)

      if (!apiKey) {
        console.error('[bot] ANTHROPIC_API_KEY not set')
        await ctx.reply('⚠️ Layanan AI belum dikonfigurasi. Hubungi admin.')
        return
      }

      const prompt = buildAnalysisPrompt()

      const [slot] = await db.update(telegramUsers)
        .set({ dailyCount: sql`${telegramUsers.dailyCount} + 1`, lastUsedDate: today, updatedAt: new Date() })
        .where(and(eq(telegramUsers.telegramId, tgId), lt(telegramUsers.dailyCount, limit)))
        .returning({ count: telegramUsers.dailyCount })
      if (!slot) {
        await ctx.reply(`⚠️ Batas analisa harianmu sudah tercapai (${limit}/${limit}).`)
        return
      }
      newCount = slot.count
      reserved = true

      const client   = new Anthropic({ apiKey })
      const response = await createAnalysisMessage(client, {
        model: modelId,
        max_tokens: 1024,
        // See app/api/analyze/route.ts — same single-shot extraction, same
        // reasoning: 0 minimizes run-to-run variance, a nonzero value doesn't.
        temperature: 0,
        tools: ANALYSIS_TOOLS,
        tool_choice: { type: 'any', disable_parallel_tool_use: true },
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mimeType, data: imgBase64 } },
            { type: 'text', text: prompt },
          ],
        }],
      })

      const toolUse = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
      if (!toolUse) {
        await refundIfFree()
        await ctx.reply('⚠️ Gagal membaca respons AI. Coba kirim ulang foto.')
        return
      }

      if (toolUse.name === 'report_non_food_image') {
        const input = toolUse.input as { message?: string }
        await refundIfFree()
        await ctx.reply(input.message ?? 'Gambar tidak mengandung makanan. Silakan foto makananmu. 📸')
        return
      }

      const analysis = toolUse.input as AnalysisResult
      analysis.notes        = sanitizeAiText(analysis.notes)
      analysis.notesEn      = sanitizeAiText(analysis.notesEn)
      analysis.assessment   = sanitizeAiText(analysis.assessment)
      analysis.assessmentEn = sanitizeAiText(analysis.assessmentEn)
      normalizeImageSource(analysis)
      if (analysis.imageSource && analysis.imageSource !== 'camera_photo') {
        console.info(`[bot] telegram ${ctx.from?.id} image source "${analysis.imageSource}" (shadow, not blocked): ${analysis.imageSourceReason ?? '-'}`)
      }

      // Hasil sudah didapat: jatah tetap terpakai walau langkah berikutnya gagal.
      reserved = false

      // Save meal to DB with source='telegram'
      if (tgUser.userId && analysis.total && analysis.dishes) {
        try {
          await db.insert(meals).values({
            userId:        tgUser.userId,
            dishNames:     analysis.dishes.map((d) => d.name),
            totalCalories: analysis.total.calories,
            totalProtein:  String(analysis.total.protein),
            totalCarbs:    String(analysis.total.carbs),
            totalFat:      String(analysis.total.fat),
            imageUrl:      `data:${mimeType};base64,${imgBase64}`,
            rawAnalysis:   analysis,
            source:        'telegram',
          })
        } catch (dbErr) {
          console.error('[bot] meal insert error:', dbErr)
        }
      }

      let ctaMessage = ''
      if (!tgUser.userId) {
        const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com'
        try {
          ctaMessage = await getCfg('telegram_after_analysis_cta') ??
            `🔗 *Simpan data & lihat riwayat lengkap di ${appUrl}*\nKetik /link untuk hubungkan akun.`
        } catch {}
      }

      const replyMsg = formatAnalysisMessage(analysis, { used: newCount, limit }, ctaMessage)
      await ctx.reply(replyMsg, { parse_mode: 'Markdown' })

    } catch (e) {
      const error = e as AnthropicError
      console.error('[bot] photo handler error:', e)
      await refund()
      if (error?.status === 529 || error?.error?.type === 'overloaded_error') {
        await ctx.reply('⚠️ Server AI sedang sibuk. Tunggu beberapa detik lalu kirim ulang foto.')
        return
      }
      if (error?.status === 429) {
        await ctx.reply('⚠️ Batas permintaan AI tercapai. Coba lagi dalam beberapa menit.')
        return
      }
      await ctx.reply('⚠️ Terjadi kesalahan. Coba kirim ulang foto.')
    }
  })

  // ── Fallback for non-photo, non-command messages ─────────────────────────
  bot.on('message', async (ctx) => {
    if (ctx.message?.text && !ctx.message.text.startsWith('/')) {
      await ctx.reply(
        '📸 Kirim foto makananmu untuk mendapatkan analisa nutrisi!\n\nKetik /help untuk panduan lengkap.',
      )
    }
  })

  return bot
}

// ── Link token handler (shared by /start deep-link and /link command) ──────
async function handleLinkToken(ctx: Context, token: string) {
  try {
    const tgUser = await getOrCreateTelegramUser(ctx)

    if (tgUser.userId) {
      await ctx.reply(
        '✅ Akun Gizku-mu sudah terhubung ke Telegram ini.\n\nKetik /unlink jika ingin memutus koneksi.',
      )
      return
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com'
    const secret  = process.env.TELEGRAM_WEBHOOK_SECRET ?? ''
    const params  = new URLSearchParams({
      token,
      tgId:      String(ctx.from!.id),
      firstName: ctx.from?.first_name ?? '',
      username:  ctx.from?.username  ?? '',
    })

    const res  = await fetch(`${baseUrl}/api/telegram/verify?${params}`, {
      headers: { 'x-gizku-internal-secret': secret },
    })
    const data = await res.json() as { ok?: boolean; alreadyLinked?: boolean; error?: string; message?: string }

    if (data.ok) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com'
      await ctx.reply(
        '🎉 *Akun Gizku berhasil terhubung!*\n\n' +
        '✅ Mulai sekarang, setiap foto makanan yang kamu kirim akan otomatis tersimpan ke akun Gizku-mu.\n\n' +
        `📊 Lihat riwayat nutrisi lengkap di: ${appUrl}\n\n` +
        'Ketik /today untuk melihat ringkasan hari ini.',
        { parse_mode: 'Markdown' },
      )
    } else if (data.error === 'token_invalid') {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com'
      await ctx.reply(
        '❌ *Kode tidak valid atau sudah kedaluwarsa.*\n\n' +
        `Minta kode baru di: *${appUrl}/settings*\n_(kode berlaku 15 menit)_`,
        { parse_mode: 'Markdown' },
      )
    } else {
      await ctx.reply('⚠️ Gagal menghubungkan akun. Coba lagi nanti.')
    }
  } catch (e) {
    console.error('[bot] handleLinkToken error:', e)
    await ctx.reply('⚠️ Gagal menghubungkan akun. Coba lagi nanti.')
  }
}
