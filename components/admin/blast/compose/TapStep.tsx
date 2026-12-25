'use client'
import { Check, ImagePlus } from 'lucide-react'
import { Button, Input, SegmentedControl, Select } from '@/components/admin/ui'
import { cn } from '@/lib/utils'
import { NOTIFICATION_SCREENS, URL_CHECK_MESSAGES, type LinkType } from '@/lib/notificationLinks'
import ContentRow from './ContentRow'
import { Row, Step } from './parts'
import type { BlastForm } from './useBlastForm'

export default function TapStep({ f }: { f: BlastForm }) {
  const c = f.urlCheck
  const msg: { tone: 'muted' | 'error' | 'ok'; text: string } = !c ? { tone: 'muted', text: '' }
    : c.ok ? { tone: 'ok', text: `${c.host} terdaftar di whitelist. Dibuka di webview dalam aplikasi Gizku.` }
    : c.reason === 'empty' ? { tone: 'muted', text: 'Hanya domain di Whitelist Domain yang bisa dipakai. gizku.com selalu terdaftar.' }
    : c.reason === 'format' ? { tone: 'error', text: URL_CHECK_MESSAGES.format }
    : c.reason === 'https' ? { tone: 'error', text: URL_CHECK_MESSAGES.https }
    : { tone: 'error', text: URL_CHECK_MESSAGES.notWhitelisted(c.host ?? '') }
  const done = (f.linkType !== 'url' || !!c?.ok) && (f.linkType !== 'detail' || !f.pageBlocks.length || f.pageState.ok) && (f.iconMode === 'default' || !!f.iconUrl)

  return (
    <Step n={3} title="Saat diketuk" done={done}>
      <SegmentedControl<LinkType>
        ariaLabel="Saat notifikasi diketuk" mobileGrid={false} value={f.linkType} onChange={f.setLinkType}
        options={[{ value: 'detail', label: 'Detail notifikasi' }, { value: 'screen', label: 'Halaman app' }, { value: 'url', label: 'Tautan web' }]}
      />
      {f.linkType === 'detail' && (
        <ContentRow label="Isi halaman" createLabel="Buat isi halaman" href="/admin/blast/new/halaman" blocks={f.pageBlocks} state={f.pageState}
          note={f.pageBlocks.length ? 'App di bawah 2.0.0 menampilkan judul dan pesan saja.' : 'Opsional. Kalau kosong, app menampilkan judul dan pesan.'} />
      )}
      {f.linkType === 'screen' && (
        <Row label="Halaman" htmlFor="blast-screen">
          <Select id="blast-screen" className="lg:max-w-[320px]" value={f.screenKey} onChange={e => f.setScreenKey(e.target.value)}>
            {NOTIFICATION_SCREENS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </Select>
        </Row>
      )}
      {f.linkType === 'url' && (
        <Row label="Tautan" htmlFor="blast-url">
          <Input
            id="blast-url" inputMode="url" autoComplete="off" placeholder="https://gizku.com/tips"
            value={f.linkUrl} aria-describedby="blast-url-msg" invalid={msg.tone === 'error'}
            onChange={e => f.setLinkUrl(e.target.value)}
          />
          <p id="blast-url-msg" className={cn('text-sm mt-1.5 leading-normal', msg.tone === 'error' ? 'text-danger-text' : msg.tone === 'ok' ? 'text-success' : 'text-secondary')}>
            {msg.tone === 'ok' && <Check size={14} aria-hidden className="inline mr-1 -mt-0.5" />}
            {msg.text}{' '}
            <a href="/admin/blast/whitelist" target="_blank" rel="noreferrer" className="font-semibold text-link underline whitespace-nowrap">Kelola whitelist</a>
          </p>
        </Row>
      )}
      <Row label="Ikon" info="Avatar di halaman Notifikasi. Ikon khusus: PNG persegi, minimal 128×128 px.">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl<'default' | 'custom'>
            ariaLabel="Ikon notifikasi" mobileGrid={false} value={f.iconMode} onChange={f.setIconMode}
            options={[{ value: 'default', label: 'Logo Gizku' }, { value: 'custom', label: 'Khusus' }]}
          />
          {f.iconMode === 'custom' && <>
            {f.iconUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={f.iconUrl} alt="Ikon khusus" className="w-10 h-10 rounded-full border border-border object-cover" />}
            <Button variant="outline" size="sm" icon={ImagePlus} loading={f.uploadingIcon} onClick={() => f.iconInputRef.current?.click()}>
              {f.iconUrl ? 'Ganti' : 'Pilih PNG'}
            </Button>
          </>}
        </div>
        <input ref={f.iconInputRef} type="file" accept="image/png" className="hidden"
          onChange={e => { const file = e.target.files?.[0]; if (file) f.handleIconFile(file); e.target.value = '' }} />
      </Row>
    </Step>
  )
}
