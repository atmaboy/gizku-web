'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import ConfirmPasswordModal, { type ConfirmRequest } from '@/components/admin/ConfirmPasswordModal'

/** Aksi `/api/admin?action=...` yang wajib password admin: tampilkan konfirmasi, kirim, muat ulang data. */
export function useAdminAction() {
  const router = useRouter()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [loading, setLoading] = useState(false)

  async function run(action: string, body: Record<string, unknown>, onSuccess?: () => void) {
    setLoading(true)
    try {
      const r = await fetch(`/api/admin?action=${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const d = await r.json()
      if (r.ok) {
        toast.success('Berhasil')
        setConfirm(null)
        onSuccess?.()
        router.refresh()
      } else {
        toast.error(d.error)
      }
    } catch {
      toast.error('Gagal menghubungi server')
    } finally {
      setLoading(false)
    }
  }

  const modal = <ConfirmPasswordModal request={confirm} loading={loading} onCancel={() => setConfirm(null)} />
  return { ask: setConfirm, run, modal, router }
}
