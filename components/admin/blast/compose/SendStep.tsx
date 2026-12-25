'use client'
import { Input, SegmentedControl, Select, Switch } from '@/components/admin/ui'
import { todayISO } from '@/lib/utils'
import { HOUR_OPTIONS } from './constants'
import { InfoTip, Step } from './parts'
import type { BlastForm } from './useBlastForm'

export default function SendStep({ f, n }: { f: BlastForm; n: number }) {
  return (
    <Step n={n} title="Kirim" done={f.sendMode === 'now' || (!!f.date && !!f.hour)} last>
      {f.isPush && (
        <div className="flex flex-wrap items-center gap-x-1">
          <span className="text-base font-semibold text-primary">Tampilkan banner push</span>
          <InfoTip label="banner push">
            Aktif: user yang push-nya aktif melihat banner, semua target tetap menerimanya di halaman Notifikasi. Mati (senyap): tidak ada banner atau bunyi, hanya badge lonceng saat app dibuka.
          </InfoTip>
          <Switch className="ml-auto" ariaLabel="Tampilkan banner push" checked={f.delivery === 'push'} onChange={v => f.setDelivery(v ? 'push' : 'silent')} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl<'now' | 'schedule'>
          ariaLabel="Waktu pengiriman" mobileGrid={false} value={f.sendMode} onChange={f.setSendMode}
          options={[{ value: 'now', label: 'Sekarang' }, { value: 'schedule', label: 'Jadwalkan' }]}
        />
        {f.sendMode === 'schedule' && <>
          <Input type="date" aria-label="Tanggal kirim" min={todayISO()} value={f.date} onChange={e => f.setDate(e.target.value)} className="w-auto" style={{ colorScheme: 'light' }} />
          <Select aria-label="Jam kirim" value={f.hour} onChange={e => f.setHour(e.target.value)} className="w-auto">
            <option value="">Jam</option>
            {HOUR_OPTIONS.map(h => <option key={h} value={h}>{h}.00</option>)}
          </Select>
          <span className="text-sm text-secondary">WIB</span>
        </>}
      </div>
    </Step>
  )
}
