'use client'
import { Send } from 'lucide-react'
import AdminPage from '@/components/admin/shell/AdminPage'
import { Button, Card, LoadingPanel, Modal } from '@/components/admin/ui'
import ChannelStep from '@/components/admin/blast/compose/ChannelStep'
import MessageStep from '@/components/admin/blast/compose/MessageStep'
import TapStep from '@/components/admin/blast/compose/TapStep'
import RecipientStep from '@/components/admin/blast/compose/RecipientStep'
import SendStep from '@/components/admin/blast/compose/SendStep'
import BlastPreview, { RecipientCard } from '@/components/admin/blast/compose/Preview'
import { useBlast } from '@/components/admin/blast/compose/BlastFormContext'

export default function BlastComposePage() {
  const f = useBlast()
  const schedule = f.sendMode === 'schedule'
  const count = f.dupActive ? f.dupCount : f.targetType === 'all' || f.isEmail ? f.estimate?.targeted ?? 0 : f.usernames.length
  const unit = f.isEmail ? 'email' : 'user'
  const channelName = f.isPush ? 'Push' : f.isTelegram ? 'Telegram' : 'Email'
  const when = f.date && f.hour ? `${f.date.split('-').reverse().join('/')} ${f.hour}.00 WIB` : ''

  if (f.loadingDuplicate) {
    return (
      <AdminPage title="Duplikat blast" breadcrumb={[{ label: 'Blast notifikasi', href: '/admin/blast' }, { label: 'Duplikat' }]}>
        <Card><LoadingPanel label="Memuat batch sumber..." /></Card>
      </AdminPage>
    )
  }

  const actions = (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button variant="link" onClick={f.resetForm} className="mr-auto">Kosongkan</Button>
      <Button variant="outline" href="/admin/blast">Batal</Button>
      <Button icon={Send} onClick={() => f.canSubmit && f.setShowConfirm(true)} disabled={!f.canSubmit} className="max-md:w-full">
        {schedule ? 'Jadwalkan' : 'Kirim'} ke {count} {unit}
      </Button>
    </div>
  )

  return (
    <AdminPage title={f.duplicate ? 'Duplikat blast' : 'Buat blast baru'} breadcrumb={[{ label: 'Blast notifikasi', href: '/admin/blast' }, { label: 'Kirim baru' }]}>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 max-lg:gap-4 items-start">
        <Card outline="brand" className="xl:col-span-8" footer={actions}>
          <ChannelStep f={f} />
          <MessageStep f={f} />
          {f.isPush && <TapStep f={f} />}
          <RecipientStep f={f} n={f.isPush ? 4 : 3} />
          <SendStep f={f} n={f.isPush ? 5 : 4} />
        </Card>
        <div className="xl:col-span-4 flex flex-col gap-5 max-lg:gap-4">
          <Card title="Pratinjau"><BlastPreview f={f} /></Card>
          <RecipientCard f={f} />
        </div>
      </div>

      <Modal
        open={f.showConfirm}
        onClose={() => !f.submitting && f.setShowConfirm(false)}
        closeDisabled={f.submitting}
        title={`${schedule ? 'Jadwalkan' : 'Kirim'} ke ${count} ${unit}?`}
        size="sm"
        footer={<>
          <Button variant="outline" onClick={() => f.setShowConfirm(false)} disabled={f.submitting}>Batal</Button>
          <Button icon={Send} loading={f.submitting} onClick={f.submit}>
            {f.submitting ? 'Memproses…' : schedule ? 'Jadwalkan' : 'Kirim sekarang'}
          </Button>
        </>}
      >
        <p className="text-base text-ink-900 leading-normal">
          {channelName}, {schedule ? `${when}.` : 'dikirim sekarang.'} Pastikan isi pesan sudah benar.
        </p>
      </Modal>
    </AdminPage>
  )
}
