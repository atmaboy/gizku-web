'use client'

import { startTransition, useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Card, ErrorPanel } from '@/components/admin/ui'

/**
 * Batas error untuk halaman admin. Tanpa ini, request RSC yang gagal di tengah jalan (koneksi putus saat
 * navigasi client-side, mis. ERR_HTTP2_PING_FAILED) menampilkan layar putih "Application error" dan baru
 * pulih setelah refresh manual. Di sini kita coba muat ulang sekali otomatis, lalu tawarkan tombol manual.
 */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter()
  const pathname = usePathname()
  const retried = useRef(false)

  useEffect(() => {
    console.error('[admin]', error)
    if (retried.current) return
    retried.current = true
    // Gangguan jaringan sesaat: render ulang segmen ini tanpa reload penuh.
    const timer = setTimeout(() => {
      startTransition(() => {
        router.refresh()
        reset()
      })
    }, 600)
    return () => clearTimeout(timer)
  }, [error, reset, router])

  return (
    <div className="p-4 md:p-6">
      <Card>
        <ErrorPanel
          title={pathname === '/admin' ? 'Dashboard gagal dimuat' : /^\/admin\/users\/.+/.test(pathname) ? 'Detail user gagal dimuat' : 'Halaman gagal dimuat'}
          body={`Sudah dicoba ulang otomatis. Periksa koneksi, lalu coba lagi.${error.digest ? ` Kode: ${error.digest}` : ''}`}
          onRetry={() => startTransition(() => { router.refresh(); reset() })}
        />
      </Card>
    </div>
  )
}
