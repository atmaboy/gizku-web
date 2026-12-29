'use client'
import { Bell, Mail, Send } from 'lucide-react'
import { SegmentedControl } from '@/components/admin/ui'
import { SENDER_OPTIONS, type FromAddress } from './constants'
import { Row, Step } from './parts'
import type { BlastForm } from './useBlastForm'

export default function ChannelStep({ f }: { f: BlastForm }) {
  return (
    <Step n={1} title="Kirim lewat" done>
      <SegmentedControl
        ariaLabel="Channel notifikasi" mobileGrid={false} value={f.channel} onChange={f.changeChannel}
        options={[{ value: 'push', label: 'Push', icon: Bell }, { value: 'telegram', label: 'Telegram', icon: Send }, { value: 'email', label: 'Email', icon: Mail }]}
      />
      {f.isEmail && (
        <Row label="Pengirim" info={<>{f.selectedSender.hint}</>}>
          <SegmentedControl<FromAddress>
            ariaLabel="Alamat pengirim" mobileGrid={false} value={f.fromAddress} onChange={f.setFromAddress}
            options={SENDER_OPTIONS.map(s => ({ value: s.value, label: s.value === 'support' ? 'Support' : 'Connect' }))}
          />
          <p className="text-sm text-secondary mt-1">{f.selectedSender.label} &lt;{f.selectedSender.address}&gt;</p>
        </Row>
      )}
    </Step>
  )
}
