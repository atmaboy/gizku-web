/** Penerus event GA4 dari app mobile, supaya API secret GA tidak ikut di dalam APK. */
import { NextRequest } from 'next/server'
import { clientIp } from '@/lib/requestIp'
import { createKeyedLimit } from '@/lib/rateLimiter'

const byIp = createKeyedLimit({ max: 120, windowMs: 60_000 })
const NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/
const MAX_BYTES = 4096
// Analytics tidak pernah menampilkan error ke app.
const done = () => new Response(null, { status: 204 })

export async function POST(req: NextRequest) {
  const id = process.env.APP_GA_MEASUREMENT_ID
  const secret = process.env.APP_GA_API_SECRET
  if (!id || !secret || !byIp(clientIp(req))) return done()

  const raw = await req.text()
  if (raw.length > MAX_BYTES) return done()
  let body: { client_id?: unknown; user_id?: unknown; events?: unknown }
  try { body = JSON.parse(raw) } catch { return done() }

  const events = Array.isArray(body?.events) ? body.events.slice(0, 5) : []
  if (typeof body.client_id !== 'string' || !events.length || !events.every(e => NAME_RE.test(String(e?.name)))) return done()

  const query = new URLSearchParams({ measurement_id: id, api_secret: secret })
  await fetch(`https://www.google-analytics.com/mp/collect?${query}`, {
    method: 'POST',
    body: JSON.stringify({ client_id: body.client_id, user_id: typeof body.user_id === 'string' ? body.user_id : undefined, events }),
    signal: AbortSignal.timeout(3000),
  }).catch(e => console.error('[analytics] gagal meneruskan event', e))
  return done()
}
