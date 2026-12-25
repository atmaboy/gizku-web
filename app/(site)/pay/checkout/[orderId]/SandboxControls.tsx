'use client'
import { useState } from 'react'

/** Kontrol simulasi pembayaran: HANYA dirender di staging (PAYMENT_SANDBOX=1). Memakai kode penerapan yang sama dengan webhook. */
export default function SandboxControls({ orderId, sig, returnUrl }: { orderId: string; sig: string; returnUrl: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function simulate(result: 'success' | 'pending' | 'failed') {
    setBusy(true); setError('')
    try {
      const r = await fetch('/api/payments/sandbox?action=simulate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId, sig, result }),
      })
      if (!r.ok) throw new Error()
      window.location.href = `${returnUrl}${returnUrl.includes('?') ? '&' : '?'}order=${encodeURIComponent(orderId)}`
    } catch {
      setError('Simulasi gagal. Coba lagi.'); setBusy(false)
    }
  }

  const btn = { minHeight: 40, borderRadius: 10, fontSize: 12, fontWeight: 600, cursor: 'pointer' } as const
  return (
    <div style={{ marginTop: 'auto', borderRadius: 12, background: '#eef0ec', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: '#5a605a' }}>Simulasi staging</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
        <button disabled={busy} onClick={() => simulate('success')} style={{ ...btn, border: 0, background: '#147a3d', color: '#fff' }}>Berhasil</button>
        <button disabled={busy} onClick={() => simulate('pending')} style={{ ...btn, border: '1px solid #cdd2ca', background: '#fff', color: '#1b1f1b' }}>Belum bayar</button>
        <button disabled={busy} onClick={() => simulate('failed')} style={{ ...btn, border: '1px solid #cdd2ca', background: '#fff', color: '#b02a26' }}>Gagal</button>
      </div>
      {error ? <div role="alert" style={{ fontSize: 12, color: '#b02a26' }}>{error}</div> : null}
    </div>
  )
}
