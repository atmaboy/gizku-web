'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Crown, Lock, XCircle } from 'lucide-react'
import { Button, FormField, Select } from '@/components/admin/ui'
import ConfirmPasswordModal, { type ConfirmRequest } from './ConfirmPasswordModal'
import { PREMIUM_GRANT_DAYS } from '@/lib/premiumGrant'

/** Beri/cabut Premium satu user (QA & beta sebelum pembelian dibuka). Setiap perubahan wajib password admin. */
export default function PremiumControls({ userId, username, active }: { userId: string; username: string; active: boolean }) {
  const router = useRouter()
  const [days, setDays] = useState<number>(90)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [loading, setLoading] = useState(false)

  async function run(daysValue: number | null, adminPassword: string) {
    setLoading(true)
    try {
      const r = await fetch('/api/admin/goals?action=set_premium', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, days: daysValue, adminPassword }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.ok) {
        toast.success(daysValue === null ? 'Premium dicabut' : 'Premium diberikan')
        setConfirm(null)
        router.refresh()
      } else {
        toast.error(d.error ?? 'Terjadi kesalahan')
        if (r.status !== 401) setConfirm(null)
      }
    } catch {
      toast.error('Gagal menghubungi server')
    } finally {
      setLoading(false)
    }
  }

  const grant = () => setConfirm({
    title: 'Beri Premium?',
    message: `@${username} mendapat Premium selama ${days} hari. User perlu menutup dan membuka ulang app untuk melihat perubahannya.`,
    confirmLabel: 'Beri Premium', severity: 'green',
    onConfirm: pwd => run(days, pwd),
  })
  const revoke = () => setConfirm({
    title: 'Cabut Premium?',
    message: `Premium @${username} dicabut sekarang dan fitur Premium kembali terkunci.`,
    confirmLabel: 'Cabut Premium', severity: 'orange',
    onConfirm: pwd => run(null, pwd),
  })

  return (
    <div className="flex flex-col gap-3 pt-3 mt-1 border-t border-border">
      <FormField label="Durasi Premium" htmlFor="premium-days">
        <Select id="premium-days" value={days} onChange={e => setDays(Number(e.target.value))}>
          {PREMIUM_GRANT_DAYS.map(d => <option key={d} value={d}>{d} hari</option>)}
        </Select>
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Button icon={Crown} onClick={grant} disabled={loading}>{active ? 'Perpanjang dari sekarang' : 'Beri Premium'}</Button>
        {active && <Button variant="outline" icon={XCircle} onClick={revoke} disabled={loading}>Cabut Premium</Button>}
      </div>
      <p className="text-xs text-secondary flex items-start gap-1.5"><Lock size={12} className="mt-0.5 shrink-0" aria-hidden />Wajib password admin. Berlaku mulai saat disimpan; di app terlihat setelah app dibuka ulang.</p>
      <ConfirmPasswordModal request={confirm} loading={loading} onCancel={() => setConfirm(null)} />
    </div>
  )
}
