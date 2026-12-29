/**
 * Halaman pembayaran placeholder (tampil di webview app). Dipakai sebelum Payment Gateway terhubung dan untuk uji
 * end-to-end di staging. `sig` = HMAC(orderId) supaya halaman tidak bisa dibuka untuk pesanan orang lain.
 */
import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { premiumOrders } from '@/drizzle/schema'
import { eq } from 'drizzle-orm'
import { isSandbox, verifyOrderSig } from '@/lib/payments/sign'
import { getGoalsConfig } from '@/lib/goalsConfig.server'
import { returnUrlPrefix } from '@/lib/premium.server'
import { fmtDateTime, fmtNum } from '@/lib/utils'
import SandboxControls from './SandboxControls'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Pembayaran', robots: { index: false, follow: false } }

const STATUS_TEXT: Record<string, string> = {
  paid: 'Pembayaran sudah diterima.', failed: 'Pembayaran tidak berhasil.', expired: 'Waktu pembayaran habis.', cancelled: 'Pesanan dibatalkan.',
}

export default async function PayCheckoutPage({ params, searchParams }: { params: Promise<{ orderId: string }>; searchParams: Promise<{ sig?: string }> }) {
  const { orderId } = await params
  const { sig } = await searchParams
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !verifyOrderSig(orderId, sig)) notFound()
  const [order] = await db.select().from(premiumOrders).where(eq(premiumOrders.id, orderId)).limit(1)
  if (!order) notFound()
  const returnUrl = returnUrlPrefix(await getGoalsConfig())
  const pending = order.status === 'pending' && !!order.expiresAt && order.expiresAt.getTime() > Date.now()

  return (
    <main style={{ minHeight: '100dvh', background: '#fff', padding: '20px 16px 24px', display: 'flex', flexDirection: 'column', gap: 16, fontFamily: 'Inter, system-ui, sans-serif', color: '#1b1f1b', maxWidth: 480, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: -0.4, color: '#0e6331' }}>Gizku</div>
        <div style={{ fontSize: 12, color: '#5a605a' }}>{order.orderNo}</div>
      </div>
      <div style={{ borderRadius: 14, background: '#f5f6f4', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 13, color: '#1b1f1b' }}>Premium {order.months} bulan</div>
        <div style={{ fontSize: 24, fontWeight: 700 }}>Rp{fmtNum(order.totalIdr)}</div>
        {pending
          ? <div style={{ fontSize: 12, color: '#7a5400' }}>Bayar sebelum {fmtDateTime(order.expiresAt)}</div>
          : <div style={{ fontSize: 12, color: '#b02a26' }}>{STATUS_TEXT[order.status] ?? 'Waktu pembayaran habis.'}</div>}
      </div>
      <div style={{ border: '1.5px dashed #cdd2ca', borderRadius: 14, padding: '18px 16px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>Metode pembayaran tampil di sini</div>
        <div style={{ fontSize: 12, color: '#5a605a' }}>QRIS, virtual account, e-wallet, dan kartu dari Payment Gateway</div>
      </div>
      {pending && isSandbox() ? <SandboxControls orderId={order.id} sig={sig!} returnUrl={returnUrl} /> : null}
      {!pending ? (
        <a href={`${returnUrl}?order=${order.id}`} style={{ marginTop: 'auto', textAlign: 'center', padding: 14, borderRadius: 1000, background: '#147a3d', color: '#fff', fontWeight: 600, textDecoration: 'none' }}>
          Kembali ke aplikasi Gizku
        </a>
      ) : null}
    </main>
  )
}
