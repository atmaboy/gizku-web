/**
 * GET /api/app-update — apakah app mobile ini harus / diajak update.
 *   Header X-App-Platform + X-App-Version; Authorization opsional (dipakai untuk update "user tertentu").
 *
 * Tidak pernah menjawab 401 (app akan logout) dan tidak pernah gagal: galat apa pun → { update: null }.
 * Saat maintenance, middleware sudah menjawab 503 lebih dulu (route ini tidak dikecualikan).
 */
import { NextRequest } from 'next/server'
import { verifyToken, extractToken } from '@/lib/auth'
import { parseAppClient } from '@/lib/appClient'
import { decideUpdate } from '@/lib/appUpdate'
import { getPublicAppUpdateConfig } from '@/lib/appUpdate.server'
import { setCors } from '@/lib/utils'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

function respond(update: ReturnType<typeof decideUpdate>) {
  const h = new Headers({ 'Cache-Control': 'no-store' }); setCors(h)
  return Response.json({ update }, { headers: h })
}

async function optionalUserId(req: NextRequest): Promise<string | null> {
  const token = extractToken(req.headers.get('Authorization'))
  if (!token) return null
  try {
    return (await verifyToken(token)).userId ?? null
  } catch {
    return null
  }
}

export async function GET(req: NextRequest) {
  try {
    const client = parseAppClient(req.headers)
    if (!client) return respond(null)
    const [config, userId] = await Promise.all([getPublicAppUpdateConfig(), optionalUserId(req)])
    return respond(decideUpdate(config, client, userId))
  } catch (e) {
    console.error('[app-update]', e)
    return respond(null)
  }
}
