/** Backoffice Paket Premium: config penjualan (wajib password admin untuk menyimpan) + kesiapan pembayaran. */
import { NextRequest } from 'next/server'
import { requireAdmin, assertAdminPassword } from '@/lib/admin'
import { getGoalsConfig, saveGoalsConfig } from '@/lib/goalsConfig.server'
import { mergeGoalsConfig, validateGoalsConfig } from '@/lib/goalsConfig'
import { mergePremiumSale } from '@/lib/premiumSale'
import { serverReadiness, returnUrlPrefix } from '@/lib/premium.server'
import { isSandbox } from '@/lib/payments/sign'
import { ok, err, setCors } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function OPTIONS() {
  const h = new Headers(); setCors(h)
  return new Response(null, { status: 204, headers: h })
}

async function overview() {
  const cfg = await getGoalsConfig()
  return {
    sale: cfg.premiumSale,
    readiness: serverReadiness(cfg),
    sandbox: isSandbox(),
    defaultReturnUrl: returnUrlPrefix({ ...cfg, premiumSale: { ...cfg.premiumSale, payment: { ...cfg.premiumSale.payment, returnUrlPrefix: '' } } }),
  }
}

export async function GET(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError
  return ok(await overview())
}

export async function POST(req: NextRequest) {
  const authError = await requireAdmin(req)
  if (authError) return authError
  if (req.nextUrl.searchParams.get('action') !== 'update_config') return err('Action tidak dikenal')

  const body = await req.json().catch(() => null)
  const pwdError = await assertAdminPassword(body?.adminPassword, req)
  if (pwdError) return pwdError
  const patch = body?.patch
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return err('Data tidak valid')

  const current = await getGoalsConfig()
  // Tiap kartu menyimpan subset field; `payment` digabung per kunci supaya kartu lain tidak tertimpa.
  const sale = mergePremiumSale({
    ...current.premiumSale, ...patch,
    payment: { ...current.premiumSale.payment, ...(patch.payment && typeof patch.payment === 'object' ? patch.payment : {}) },
  })
  if (sale.payment.provider === 'placeholder' && !isSandbox()) return err('Provider placeholder hanya untuk staging (PAYMENT_SANDBOX=1)')
  const next = mergeGoalsConfig({ ...current, premiumSale: sale })
  const msg = validateGoalsConfig(next)
  if (msg) return err(msg)
  await saveGoalsConfig(next)
  return ok(await overview())
}
