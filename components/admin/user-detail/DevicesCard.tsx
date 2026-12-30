'use client'
import { useState } from 'react'
import { Smartphone } from 'lucide-react'
import MaskedId from '@/components/admin/MaskedId'
import { Badge, Button, Card, EmptyState, KeyValue, Modal, SegmentedControl } from '@/components/admin/ui'

/** Semua tanggal sudah diformat di server supaya sama di server dan browser. */
export type DeviceView = {
  deviceId: string
  label: string
  version: string
  build: string | null
  active: boolean
  language: string | null
  firstSeen: string
  lastSeen: string
  /** "Sejak 24 Des 2026" (aktif) atau "3 sampai 23 Des 2026". */
  used: string
}
export type ClientView = { key: string; label: string; build: string | null; used: string }

export default function DevicesCard({ username, devices, clients, mealPlatforms, web }: {
  username: string; devices: DeviceView[]; clients: ClientView[]; mealPlatforms: string[]; web: string[]
}) {
  const active = devices.filter(d => d.active)
  const list = active.length ? active : devices.slice(0, 1)
  const [picked, setPicked] = useState(list[0]?.deviceId ?? '')
  const [history, setHistory] = useState(false)
  const d = list.find(x => x.deviceId === picked) ?? list[0]
  const nothing = !d && clients.length === 0 && mealPlatforms.length === 0 && web.length === 0

  return (
    <Card
      title={active.length ? `Perangkat aktif (${active.length})` : devices.length ? `Perangkat (${devices.length})` : 'Perangkat'}
      tools={nothing ? undefined : <>
        {(devices.length > 0 || clients.length > 0) && <Button variant="link" size="sm" onClick={() => setHistory(true)}>Riwayat perangkat</Button>}
        {d && (active.length
          ? <Badge variant="soft" size="sm">Push aktif di {active.length} perangkat</Badge>
          : <Badge variant="light" size="sm">Tanpa push</Badge>)}
      </>}
    >
      {nothing ? (
        <EmptyState icon={Smartphone} title="Belum ada perangkat" description="Belum ada app atau catatan makanan lewat web yang tercatat." />
      ) : d ? (
        <KeyValue
          dense
          items={[
            {
              label: 'Platform',
              value: list.length > 1
                ? <SegmentedControl size="sm" mobileGrid={false} ariaLabel="Pilih perangkat" value={d.deviceId} onChange={setPicked} options={list.map(x => ({ value: x.deviceId, label: x.label }))} />
                : d.label,
            },
            { label: 'Versi app', value: <>{d.version}{d.build && <span className="text-secondary font-normal"> build {d.build}</span>}</> },
            { label: 'Bahasa', value: d.language ?? <span className="text-secondary font-normal">Tidak tercatat</span> },
            { label: 'Pertama terlihat', value: d.firstSeen },
            { label: 'Terakhir terlihat', value: d.lastSeen },
            { label: 'ID perangkat', value: <MaskedId key={d.deviceId} value={d.deviceId} label="" /> },
            ...(web.length ? [{ label: 'Juga lewat web', value: web.join(', ') }] : []),
          ]}
        />
      ) : (
        <KeyValue
          dense
          items={[
            { label: 'Platform', value: [...mealPlatforms, ...web].join(', ') || clients[0]?.label || '—' },
            // User web saja tidak punya versi app.
            ...(mealPlatforms.length || clients.length ? [{ label: 'Versi app', value: clients[0]?.label ?? <span className="text-secondary font-normal">Belum melapor, app perlu diperbarui</span> }] : []),
          ]}
        />
      )}

      <Modal open={history} onClose={() => setHistory(false)} title={`Riwayat perangkat @${username}`} size="lg">
        <ul className="list-none m-0 p-0">
          {devices.map(x => (
            <li key={x.deviceId} className="py-3 border-t border-border first:border-t-0 first:pt-0 flex flex-wrap items-center gap-x-4 gap-y-1">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-primary">{x.label}</p>
                <MaskedId value={x.deviceId} label="ID" />
              </div>
              <span className="text-sm tabular-nums">{x.version}{x.build && <span className="text-secondary"> build {x.build}</span>}</span>
              <span className="text-sm text-secondary tabular-nums">{x.used}</span>
              <Badge variant={x.active ? 'soft' : 'light'} size="sm">{x.active ? 'Aktif' : 'Tidak aktif'}</Badge>
            </li>
          ))}
        </ul>
        {clients.length > 0 && <>
          <p className="text-sm font-semibold text-primary mt-4 mb-1">Versi app yang pernah dipakai</p>
          <ul className="list-none m-0 p-0">
            {clients.map(c => (
              <li key={c.key} className="py-2 border-t border-border first:border-t-0 flex flex-wrap justify-between gap-2 text-sm">
                <span className="font-semibold text-primary">{c.label}{c.build && <span className="text-secondary font-normal"> build {c.build}</span>}</span>
                <span className="text-secondary tabular-nums">{c.used}</span>
              </li>
            ))}
          </ul>
        </>}
      </Modal>
    </Card>
  )
}
