/**
 * app/api/telegram/webhook/route.ts
 * Receives Telegram webhook updates and dispatches to grammY bot.
 * Validates X-Telegram-Bot-Api-Secret-Token header for security.
 *
 * Optimization: botInfo is cached in module scope so bot.init() (getMe)
 * is only called ONCE per cold start, not on every request.
 * This saves ~300-500ms latency per photo analysis request.
 */

import { NextRequest, NextResponse } from 'next/server'
import { Bot } from 'grammy'
import { checkSharedSecret } from '@/lib/sharedSecret'
import { createBot } from '@/lib/bot'

export const runtime = 'nodejs'
export const maxDuration = 60

// Cache botInfo at module level — persists across warm invocations.
// On cold start this will be null and bot.init() will be called once.
let cachedBotInfo: Bot['botInfo'] | null = null

export async function POST(req: NextRequest) {
  try {
    const token = process.env.TELEGRAM_BOT_TOKEN
    if (!token) {
      console.error('[webhook] TELEGRAM_BOT_TOKEN is not set')
      return NextResponse.json({ error: 'Bot not configured' }, { status: 503 })
    }

    const denied = checkSharedSecret(process.env.TELEGRAM_WEBHOOK_SECRET, req.headers.get('x-telegram-bot-api-secret-token'))
    if (denied) {
      console.warn('[webhook] Rejected request:', denied === 503 ? 'TELEGRAM_WEBHOOK_SECRET kosong' : 'invalid secret token')
      return NextResponse.json({ error: denied === 503 ? 'Bot not configured' : 'Unauthorized' }, { status: denied })
    }

    const update = await req.json()
    const bot = createBot(token)

    if (cachedBotInfo) {
      // Warm invocation: skip bot.init() entirely, reuse cached botInfo
      bot.botInfo = cachedBotInfo
    } else {
      // Cold start: call init() once to fetch botInfo from Telegram
      await bot.init()
      cachedBotInfo = bot.botInfo
      console.log('[webhook] bot.init() completed, botInfo cached:', cachedBotInfo?.username)
    }

    // Handle update without polling — single shot
    await bot.handleUpdate(update)

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[webhook] unhandled error:', e)
    // Always return 200 to Telegram so it doesn't retry endlessly
    return NextResponse.json({ ok: true })
  }
}

/** GET /api/telegram/webhook: health check tanpa rincian konfigurasi. */
export async function GET() {
  return NextResponse.json({ ok: true, service: 'gizku-telegram-bot' })
}
