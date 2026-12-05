/**
 * Event dari app mobile (fire-and-forget, tidak pernah mengganggu alur app).
 *
 * POST /api/app-events   body: { type: 'review_prompt', event: 'requested'|'completed'|'error'|'skipped',
 *                                attempt?, durationMs?, likelyShown?, skipReason? }
 *   Header X-App-Platform / X-App-Version / X-Device-Id (sama seperti request mobile lain) ikut dicatat.
 *   Event Google Play in-app review → tabel review_prompt_log (sql/026). Butuh login.
 */
import { NextRequest } from 'next/server'
import { verifyToken, extractToken } from '@/lib/auth'
import { ok, err, setCors } from '@/lib/utils'
import { parseAppClient } from '@/lib/appClient'
import { parseReviewPromptEvent, recordReviewPromptEvent } from '@/lib/appEvents'

export const runtime = 'nodejs'

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

export async function POST(req: NextRequest) {
  const token = extractToken(req.headers.get('Authorization'))
  if (!token) return err('Token diperlukan', 401)
  let userId: string | undefined
  try {
    userId = (await verifyToken(token)).userId
  } catch {
    return err('Token tidak valid atau kadaluarsa', 401)
  }
  if (!userId) return err('Token tidak valid atau kadaluarsa', 401)

  // Body kecil saja; di atas batas ini jelas bukan event dari app.
  const raw = await req.text()
  if (raw.length > 2048) return err('Payload terlalu besar', 413)
  let body: unknown
  try { body = JSON.parse(raw) } catch { return err('Body tidak valid', 400) }

  const event = parseReviewPromptEvent(body)
  if (!event) return err('Event tidak dikenal', 400)

  await recordReviewPromptEvent(userId, parseAppClient(req.headers), event)
  return ok({ ok: true })
}
