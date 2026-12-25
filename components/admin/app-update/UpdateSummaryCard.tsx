'use client'
import { useEffect, useState } from 'react'
import { Smartphone } from 'lucide-react'
import { Badge, Button, Card } from '@/components/admin/ui'
import { PLATFORM_NAME, UPDATE_PLATFORMS, type AppUpdateConfig } from '@/lib/appUpdate'

/** Ringkasan di Pengaturan; aturannya diubah di /admin/app-update. */
export default function UpdateSummaryCard() {
  const [config, setConfig] = useState<AppUpdateConfig | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    fetch('/api/admin/app-update')
      .then(r => r.ok ? r.json() : Promise.reject(new Error()))
      .then(d => setConfig(d.config))
      .catch(() => setFailed(true))
  }, [])

  return (
    <Card outline="brand">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <h2 className="flex items-center gap-2 text-md font-semibold text-primary mr-auto">
          <Smartphone size={18} className="text-secondary" aria-hidden />Update Aplikasi
        </h2>
        {!config ? <span className="text-sm text-secondary">{failed ? 'Status gagal dimuat' : 'Memuat...'}</span> : UPDATE_PLATFORMS.map(p => {
          const c = config[p]
          return (
            <p key={p} className="flex items-center gap-2 text-base">
              <span className="font-semibold text-primary">{PLATFORM_NAME[p]}</span>
              {c.mode === 'off'
                ? <Badge variant="light" size="sm">Mati</Badge>
                : <><Badge variant={c.mode === 'force' ? 'danger' : 'warning'} size="sm">{c.mode === 'force' ? 'Force' : 'Soft'}</Badge>
                    {c.upTo && <span className="text-secondary">{c.upTo} ke bawah</span>}</>}
            </p>
          )
        })}
        <Button href="/admin/app-update">Atur update</Button>
      </div>
    </Card>
  )
}
