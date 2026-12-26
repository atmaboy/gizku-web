import { applyPremiumFloor } from '@/lib/premiumQuota'
import { getGoalsConfig } from '@/lib/goalsConfig.server'
import { NextRequest } from 'next/server'
import { createHash } from 'crypto'
import { db } from '@/lib/db'
import { dailyUsage, meals } from '@/drizzle/schema'
import { liveMeal } from '@/lib/mealQuery'
import { verifyToken, extractToken } from '@/lib/auth'
import { getCfg, getGlobalLimit } from '@/lib/admin'
import { computeEffectiveLimit } from '@/lib/limitLedger'
import { ok, err, setCors, todayISO } from '@/lib/utils'
import { checkMaintenance, maintenanceResponse } from '@/lib/maintenance'
import { eq, and, gte, desc } from 'drizzle-orm'
import { reserveDailyQuota, refundDailyQuota, isNonFoodRefundable } from '@/lib/quota'
import { checkBase64Image } from '@/lib/imageUpload'
import Anthropic from '@anthropic-ai/sdk'
import { ANALYSIS_TOOLS, buildAnalysisPrompt, normalizeImageSource, sanitizeAiText } from '@/lib/analysisPrompt'

// A duplicate submission of the exact same (user, image) pair inside this
// window — e.g. a capture UI firing its file-picker `onChange` twice for one
// physical photo — reuses the earlier result instead of asking Claude again:
// same bytes in, same answer out, and the user's daily quota isn't charged
// twice for what they experienced as a single tap. A deliberate re-photograph
// of a similar-looking dish never collides here — the encoded bytes differ.
const DEDUP_WINDOW_MS = 60_000

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

type AnthropicError = {
  status?: number
  code?: string
  name?: string
  error?: { type?: string }
  response?: { error?: unknown }
}

// Retry with exponential backoff for 529 Overloaded errors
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
      const delay = Math.pow(2, attempt) * 1000
      await new Promise(resolve => setTimeout(resolve, delay))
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
    console.warn(`[analyze] Model "${params.model}" rejected temperature, retrying without it`)
    const withoutTemperature = { ...params }
    delete withoutTemperature.temperature
    return await callWithRetry(() => client.messages.create(withoutTemperature))
  }
}

export async function POST(req: NextRequest) {
  const { enabled } = await checkMaintenance()
  if (enabled) return maintenanceResponse()

  const token = extractToken(req.headers.get('Authorization'))
  if (!token) return err('Token diperlukan', 401)
  let payload: { userId: string; username: string }
  try {
    const p = await verifyToken(token)
    if (!p.userId) throw new Error()
    payload = { userId: p.userId, username: p.username! }
  } catch {
    return err('Token tidak valid', 401)
  }

  const { users } = await import('@/drizzle/schema')
  const { eq: eqOp } = await import('drizzle-orm')
  const [user] = await db.select({ dailyLimit: users.dailyLimit, premiumUntil: users.premiumUntil }).from(users)
    .where(eqOp(users.id, payload.userId)).limit(1)

  const globalLimit = await getGlobalLimit()
  const floor       = applyPremiumFloor(user?.dailyLimit ?? globalLimit, user?.premiumUntil, (await getGoalsConfig()).premiumSale.premiumDailyQuota)
  // Effective limit = max(existing floor, active "Request Kenaikan Limit
  // Analisa" tier total/day) — only ever adds on top, never reduces it.
  const userLimit   = await computeEffectiveLimit(payload.userId, floor)
  const today       = todayISO()

  const [usage] = await db.select().from(dailyUsage)
    .where(and(eq(dailyUsage.userId, payload.userId), eq(dailyUsage.date, today)))
    .limit(1)

  if ((usage?.count ?? 0) >= userLimit) {
    return err(`Batas analisa harian (${userLimit}x) sudah tercapai`, 429, 'quota_exceeded')
  }

  const contentType = req.headers.get('content-type') || ''
  let imageBase64 = '', mimeType = 'image/jpeg', correction = ''

  if (contentType.includes('application/json')) {
    const body  = await req.json()
    imageBase64 = body.image || ''
    mimeType    = body.mimeType || 'image/jpeg'
    correction  = body.correction || ''
  } else if (contentType.includes('multipart/form-data')) {
    const form  = await req.formData()
    const file  = form.get('image') as File
    if (!file) return err('Gambar diperlukan')
    const buf   = await file.arrayBuffer()
    imageBase64 = Buffer.from(buf).toString('base64')
    mimeType    = file.type || 'image/jpeg'
    correction  = (form.get('correction') as string) || ''
  } else {
    return err('Content-Type tidak didukung')
  }

  if (!imageBase64) return err('Gambar diperlukan')

  const badImage = checkBase64Image(imageBase64, mimeType)
  if (badImage) return err(badImage)

  const imageHash = createHash('sha256').update(imageBase64).digest('hex')

  // Corrections always need a fresh Claude call — never replay a cached
  // result for those, the whole point is re-analyzing with new guidance.
  if (!correction.trim()) {
    const [recent] = await db.select().from(meals)
      .where(and(
        eq(meals.userId, payload.userId),
        eq(meals.imageHash, imageHash),
        liveMeal,
        gte(meals.loggedAt, new Date(Date.now() - DEDUP_WINDOW_MS)),
      ))
      .orderBy(desc(meals.loggedAt))
      .limit(1)

    if (recent) {
      console.info(`[analyze] Duplicate image from user ${payload.userId}, reusing meal ${recent.id} instead of calling Claude again`)
      return ok({
        analysis: recent.rawAnalysis,
        imageDataUrl: `data:${mimeType};base64,${imageBase64}`,
        usage: { used: usage?.count ?? 0, limit: userLimit, remaining: Math.max(0, userLimit - (usage?.count ?? 0)) },
        imageHash,
      })
    }
  }

  const apiKey  = await getCfg('anthropic_api_key') || process.env.ANTHROPIC_API_KEY
  if (!apiKey) return err('API key Anthropic belum dikonfigurasi', 503)
  const modelId = await getCfg('anthropic_model') || 'claude-sonnet-5'
  console.info(`[analyze] Using model "${modelId}"`)

  const correctionPrompt = buildAnalysisPrompt(correction)

  const used = await reserveDailyQuota(payload.userId, today, userLimit)
  if (used === null) return err(`Batas analisa harian (${userLimit}x) sudah tercapai`, 429, 'quota_exceeded')
  // Respons tanpa makanan tetap membayar AI, jadi pengembalian jatahnya dibatasi.
  const refundIfFree = async () => {
    if (isNonFoodRefundable(payload.userId, today)) await refundDailyQuota(payload.userId, today)
  }

  type AnalysisResult = {
    dishes?: { name: string }[]
    total?: { calories: number; protein: number; carbs: number; fat: number }
    notes?: string
    notesEn?: string
    healthScore?: number
    assessment?: string
    assessmentEn?: string
    imageSource?: string
    imageSourceReason?: string
  }

  let analysis: AnalysisResult
  try {
    const client = new Anthropic({ apiKey })
    const response = await createAnalysisMessage(client, {
      model: modelId,
      max_tokens: 1024,
      // 0, not a small positive value — this is a single-shot structured
      // extraction (one tool call, no ensembling/majority-vote across
      // samples), so lower temperature strictly means lower run-to-run
      // variance. A prior revision set this to 0.2 believing it was more
      // consistent than 0; that compared 0.2 against the *previous* default
      // of 1.0, not against 0 — going lower keeps helping.
      temperature: 0,
      tools: ANALYSIS_TOOLS,
      tool_choice: { type: 'any', disable_parallel_tool_use: true },
      messages: [{
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: mimeType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp', data: imageBase64 },
          },
          {
            type: 'text',
            text: correctionPrompt,
          },
        ],
      }],
    })

    const toolUse = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
    if (!toolUse) {
      await refundIfFree()
      return err('Gagal memparse respons AI')
    }

    if (toolUse.name === 'report_non_food_image') {
      const input = toolUse.input as { message?: string }
      await refundIfFree()
      return err(input.message || 'Gambar tidak mengandung makanan. Silakan foto makananmu.', 422)
    }

    analysis = toolUse.input as AnalysisResult
    analysis.notes        = sanitizeAiText(analysis.notes)
    analysis.notesEn      = sanitizeAiText(analysis.notesEn)
    analysis.assessment   = sanitizeAiText(analysis.assessment)
    analysis.assessmentEn = sanitizeAiText(analysis.assessmentEn)
    normalizeImageSource(analysis)
    if (analysis.imageSource && analysis.imageSource !== 'camera_photo') {
      console.info(`[analyze] user ${payload.userId} image source "${analysis.imageSource}" (shadow, not blocked): ${analysis.imageSourceReason ?? '-'}`)
    }

  } catch (e) {
    // Panggilan AI gagal: user tidak menerima apa-apa, jatahnya dikembalikan.
    await refundDailyQuota(payload.userId, today)
    const error = e as AnthropicError
    const body = error?.error ?? null

    if (error?.status === 529 || (body as { type?: string })?.type === 'overloaded_error') {
      return err('Server AI sedang sibuk. Tunggu beberapa detik lalu coba lagi.', 503, 'ai_busy')
    }
    if (error?.status === 429) {
      // 503, bukan 429: 429 hanya untuk kuota user. App lama menampilkan "Server sibuk".
      return err('Server AI sedang sibuk. Coba lagi dalam beberapa menit.', 503, 'ai_busy')
    }
    if (error?.status === 401) {
      return err('API key Anthropic tidak valid. Hubungi admin.', 503)
    }
    if (error?.code === 'ETIMEDOUT' || error?.code === 'ECONNRESET' || error?.name === 'TimeoutError') {
      return err('Koneksi ke AI timeout. Coba lagi.', 503)
    }

    console.error('[analyze] Anthropic error:', e)
    return err('Analisa gagal. Coba lagi beberapa saat.', 500)
  }

  return ok({
    analysis,
    imageDataUrl: `data:${mimeType};base64,${imageBase64}`,
    usage: { used, limit: userLimit, remaining: Math.max(0, userLimit - used) },
    imageHash,
  })
}
