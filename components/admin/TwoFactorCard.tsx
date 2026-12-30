'use client'
import { useCallback, useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, Button, Card, FormField, Input } from '@/components/admin/ui'

type Status = { enabled: boolean; bypassedByEnv: boolean; telegramReady: boolean; backupRemaining: number }

async function post(action: string, body: Record<string, unknown>) {
  try {
    const r = await fetch(`/api/admin?action=${action}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const data = await r.json().catch(() => ({}))
    return { ok: r.ok, status: r.status, data }
  } catch {
    return { ok: false, status: 0, data: { error: 'Gagal menghubungi server' } }
  }
}

/** Nyalakan / matikan verifikasi 2 langkah admin. Menyalakan baru berhasil setelah kode uji diterima. */
export default function TwoFactorCard() {
  const [status, setStatus] = useState<Status | null>(null)
  const [password, setPassword] = useState('')
  const [challengeId, setChallengeId] = useState('')
  const [code, setCode] = useState('')
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    fetch('/api/admin?action=2fa_status')
      .then(r => r.ok ? r.json() : null)
      .then(setStatus)
      .catch(() => {})
  }, [])
  useEffect(load, [load])

  async function run(action: string, body: Record<string, unknown>, onOk: (data: { challengeId?: string; backupCodes?: string[] }) => void) {
    setBusy(true)
    const res = await post(action, body)
    setBusy(false)
    if (res.ok) return onOk(res.data)
    toast.error(res.data.error ?? 'Terjadi kesalahan')
    if (res.status === 410) { setChallengeId(''); setCode('') }
  }

  const start = () => run('2fa_start_enable', { adminPassword: password }, d => { setChallengeId(d.challengeId ?? ''); setPassword('') })
  const confirm = () => run('2fa_confirm_enable', { challengeId, code }, d => {
    setBackupCodes(d.backupCodes ?? []); setChallengeId(''); setCode(''); load()
  })
  const disable = () => run('2fa_disable', { adminPassword: password }, () => {
    setPassword(''); setBackupCodes([]); toast.success('Verifikasi 2 langkah dimatikan'); load()
  })

  if (!status) return null

  return (
    <Card outline="brand" icon={ShieldCheck} title="Verifikasi 2 Langkah" bodyClassName="flex flex-col gap-4">
      <p className="text-sm text-secondary">
        {status.enabled
          ? `Aktif. Login admin meminta kode Telegram. Kode cadangan tersisa: ${status.backupRemaining}.`
          : 'Nonaktif. Login admin hanya memakai password.'}
      </p>
      {status.bypassedByEnv && <Alert variant="light">Sedang dilewati karena env ADMIN_2FA_DISABLED=true.</Alert>}
      {!status.telegramReady && <Alert variant="light">Env ADMIN_TELEGRAM_CHAT_ID atau TELEGRAM_BOT_TOKEN belum diisi.</Alert>}

      {backupCodes.length > 0 && (
        <div className="rounded-md bg-sunken p-4" role="status">
          <p className="text-sm font-semibold text-primary mb-2">Simpan kode cadangan ini sekarang. Tidak akan ditampilkan lagi.</p>
          <ul className="grid grid-cols-2 gap-1 font-mono text-sm text-primary">
            {backupCodes.map(c => <li key={c}>{c}</li>)}
          </ul>
        </div>
      )}

      {challengeId ? (
        <>
          <FormField label="Kode dari Telegram" htmlFor="cfg-2fa-code">
            <Input id="cfg-2fa-code" value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
          </FormField>
          <Button onClick={confirm} loading={busy} disabled={busy || code.trim().length !== 6}>Konfirmasi</Button>
        </>
      ) : (
        <>
          <FormField label="Password admin" htmlFor="cfg-2fa-pwd">
            <Input id="cfg-2fa-pwd" type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
          </FormField>
          {status.enabled ? (
            <Button onClick={disable} loading={busy} disabled={busy || !password}>Matikan</Button>
          ) : (
            <Button onClick={start} loading={busy} disabled={busy || !password || !status.telegramReady}>Kirim kode uji</Button>
          )}
        </>
      )}
    </Card>
  )
}
