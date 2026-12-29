/** Backoffice API Update Aplikasi: overview, cari user, simpan per platform (wajib password admin). */
import { NextRequest } from 'next/server'
import { requireAdmin, assertAdminPassword } from '@/lib/admin'
import { getAppUpdateOverview, resolveUsers, saveAppUpdatePlatform, MAX_RESOLVE_TERMS } from '@/lib/appUpdate.server'
import { ok, err, setCors } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

export async function GET(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError
  return ok(await getAppUpdateOverview())
}

export async function POST(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError
  const action = req.nextUrl.searchParams.get('action')
  const body = await req.json().catch(() => null)

  if (action === 'resolve_users') {
    const terms: unknown = body?.terms
    if (!Array.isArray(terms) || !terms.every((t): t is string => typeof t === 'string')) return err('Data tidak valid')
    if (terms.length > MAX_RESOLVE_TERMS) return err(`Maksimal ${MAX_RESOLVE_TERMS} baris sekali tempel`)
    return ok(await resolveUsers(terms))
  }

  if (action === 'save') {
    const pwdError = await assertAdminPassword(body?.adminPassword, req)
    if (pwdError) return pwdError
    const platform = body?.platform
    if (platform !== 'android' && platform !== 'ios') return err('Platform tidak valid')
    const config = body?.config
    if (!config || typeof config !== 'object' || Array.isArray(config)) return err('Data tidak valid')
    const { error } = await saveAppUpdatePlatform(platform, config)
    if (error) return err(error)
    return ok(await getAppUpdateOverview())
  }

  return err('Action tidak dikenal')
}
