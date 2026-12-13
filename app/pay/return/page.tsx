/** Halaman kecil setelah pembayaran bila dibuka di browser luar. App mencegat URL ini sebelum dimuat (webview pembayaran). */
export const metadata = { title: 'Kembali ke aplikasi', robots: { index: false, follow: false } }

export default function PayReturnPage() {
  return (
    <main style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24, textAlign: 'center', fontFamily: 'Inter, system-ui, sans-serif', color: '#241e19' }}>
      <div style={{ fontSize: 18, fontWeight: 700, color: '#305f29' }}>Gizku</div>
      <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Kembali ke aplikasi Gizku</h1>
      <p style={{ margin: 0, fontSize: 14, color: '#6b5c4a', maxWidth: 320 }}>Buka aplikasi Gizku untuk melihat status pembayaranmu.</p>
    </main>
  )
}
