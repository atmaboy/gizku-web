'use client'
import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { toast } from 'sonner'
import { AddonButton, Alert, Badge, Button, Card, FormField, Input, InputGroup, Modal, Switch } from '@/components/admin/ui'
import { useAdminAction } from './useAdminAction'

type Props = {
  userId: string
  username: string
  isActive: boolean
  dailyLimit: number | null
  globalLimit: number
  mustChangePassword: boolean
  /** Ringkasan riwayat password, mis. "Terakhir diubah 24 Des 2026 oleh Admin (dina)". */
  passwordNote: string
  /** null kalau user tidak punya email: baris "Email blast" tidak tampil. */
  emailBlast: { stoppedLabel: string | null } | null
}

function Row({ title, note, danger, children }: { title: string; note?: React.ReactNode; danger?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-t border-border first:border-t-0 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className={`text-base font-semibold ${danger ? 'text-danger-text' : 'text-primary'}`}>{title}</p>
        {note && <p className="text-sm text-secondary mt-0.5">{note}</p>}
      </div>
      <div className="flex items-center gap-2 max-md:w-full">{children}</div>
    </div>
  )
}

export default function AccountSettings({ userId, username, isActive, dailyLimit, globalLimit, mustChangePassword, passwordNote, emailBlast }: Props) {
  const { ask, run, modal, router } = useAdminAction()
  const [limit, setLimit] = useState(dailyLimit?.toString() ?? '')
  const [resetOpen, setResetOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [shown, setShown] = useState(false)
  const mismatch = repeat.length > 0 && password !== repeat

  const [receive, setReceive] = useState(!emailBlast?.stoppedLabel)
  const [savingBlast, setSavingBlast] = useState(false)
  /** Langsung tersimpan. Kalau gagal, saklar kembali ke posisi semula. */
  async function saveEmailBlast(next: boolean) {
    setReceive(next)
    setSavingBlast(true)
    try {
      const res = await fetch('/api/admin?action=set_email_blast', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, receive: next }),
      })
      if (!res.ok) throw new Error()
      router.refresh()
    } catch {
      setReceive(!next)
      toast.error('Belum tersimpan. Coba lagi.')
    } finally {
      setSavingBlast(false)
    }
  }

  const closeReset = () => { setResetOpen(false); setPassword(''); setRepeat(''); setShown(false) }

  const saveLimit = () => ask({
    title: 'Simpan limit harian?',
    message: `Limit harian untuk @${username} akan diperbarui.`,
    confirmLabel: 'Simpan', severity: 'green',
    onConfirm: adminPassword => run('update_user', { userId, dailyLimit: limit === '' ? null : parseInt(limit), isActive, adminPassword }),
  })
  const resetPassword = () => {
    const newPassword = password
    setResetOpen(false)
    ask({
      title: `Reset password @${username}?`,
      message: 'User wajib mengganti password ini saat login berikutnya. Catat password sementara ini sebelum melanjutkan.',
      confirmLabel: 'Reset Password', severity: 'red',
      onConfirm: adminPassword => run('reset_user_password', { userId, newPassword, adminPassword }, closeReset),
    })
  }
  const remove = () => ask({
    title: `Hapus user @${username} permanen?`,
    message: 'Semua data (riwayat makanan, dsb) akan ikut terhapus. Tindakan ini tidak dapat dibatalkan.',
    confirmLabel: 'Hapus Permanen', severity: 'red',
    onConfirm: adminPassword => run('delete_user', { userId, adminPassword }, () => router.push('/admin/users')),
  })

  const eye = (
    <AddonButton label={shown ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setShown(v => !v)}>
      {shown ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
    </AddonButton>
  )

  return (
    <Card title="Pengaturan akun">
      <Row title="Limit harian" note="Foto per hari. Kosongkan untuk ikut global.">
        <Input
          type="number" min={1} max={9999} inputMode="numeric" aria-label="Limit harian"
          value={limit} onChange={e => setLimit(e.target.value)} placeholder={`Global: ${globalLimit}`} className="md:w-32"
        />
        <Button onClick={saveLimit} disabled={limit === (dailyLimit?.toString() ?? '')}>Simpan</Button>
      </Row>
      {emailBlast && (
        <Row
          title="Email blast"
          note={receive ? 'Menerima email blast.' : `${emailBlast.stoppedLabel ? `Berhenti sejak ${emailBlast.stoppedLabel}. ` : ''}Blast email melewati user ini.`}
        >
          <Switch checked={receive} onChange={saveEmailBlast} disabled={savingBlast} ariaLabel="Email blast" />
        </Row>
      )}
      <Row
        title="Password"
        note={<>{passwordNote}{mustChangePassword && <> <Badge variant="warning" size="sm">Belum diganti user</Badge></>}</>}
      >
        <Button variant="outline" onClick={() => setResetOpen(true)} className="max-md:w-full">Reset password</Button>
      </Row>
      <Row title="Hapus user" danger note="Riwayat makanan dan semua datanya ikut terhapus. Tidak bisa dibatalkan.">
        <Button variant="outline-danger" onClick={remove} className="max-md:w-full">Hapus permanen</Button>
      </Row>

      <Modal
        open={resetOpen}
        onClose={closeReset}
        title={`Reset password @${username}`}
        footer={<>
          <Button variant="outline" onClick={closeReset}>Batal</Button>
          <Button variant="danger" onClick={resetPassword} disabled={password.length < 6 || password !== repeat}>Lanjut</Button>
        </>}
      >
        <div className="flex flex-col gap-4">
          <FormField label="Password baru" htmlFor="reset-new">
            <InputGroup append={eye}>
              <Input id="reset-new" type={shown ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Min. 6 karakter" autoComplete="new-password" />
            </InputGroup>
          </FormField>
          <FormField label="Ulangi password baru" htmlFor="reset-confirm" error={mismatch ? 'Password tidak cocok' : undefined}>
            <Input id="reset-confirm" type={shown ? 'text' : 'password'} value={repeat} onChange={e => setRepeat(e.target.value)} autoComplete="new-password" invalid={mismatch} />
          </FormField>
          <Alert variant="warning" title="Perhatian.">
            Setelah direset, user dipaksa mengganti password saat login berikutnya. Beritahu password sementara ini secara langsung.
          </Alert>
        </div>
      </Modal>
      {modal}
    </Card>
  )
}
