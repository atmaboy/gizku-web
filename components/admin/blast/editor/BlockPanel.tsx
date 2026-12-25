'use client'
import { useRef, useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, Bold, CircleAlert, List, ListOrdered, Text, Upload } from 'lucide-react'
import { Button, Input, Select, Textarea } from '@/components/admin/ui'
import { cn } from '@/lib/utils'
import { EMAIL_LIMITS } from '@/lib/blastEmailBlocks'
import { NOTIFICATION_SCREENS } from '@/lib/notificationLinks'
import { prepareBlockImage } from '@/lib/clientImage'
import { BLOCK_NAMES, textOf, withText, type EditorBlock, type EditorMode } from './model'

type Option<T> = { value: T; label: string; icon?: React.ReactNode }

function Choice<T extends string | number>({ label, value, options, onChange, disabled }: {
  label: string; value: T; options: (Option<T> & { disabled?: boolean })[]; onChange: (v: T) => void; disabled?: boolean
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-md bg-muted p-1">
      {options.map(o => {
        const off = disabled || o.disabled
        const on = o.value === value && !off
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} disabled={off} onClick={() => onChange(o.value)}
            className={cn('flex-1 min-h-11 rounded-sm px-1 py-1 flex flex-col items-center justify-center gap-1 text-sm font-semibold',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
              on ? 'bg-brand text-white' : off ? 'text-ink-500 cursor-not-allowed' : 'text-ink-900 hover:bg-surface')}>
            {o.icon}{o.label}
          </button>
        )
      })}
    </div>
  )
}

function Field({ label, htmlFor, extra, error, help, children }: {
  label: string; htmlFor?: string; extra?: string; error?: string | null; help?: string; children: React.ReactNode
}) {
  return (
    <div>
      <div className="flex justify-between gap-2 mb-1.5">
        {htmlFor ? <label htmlFor={htmlFor} className="text-base font-semibold text-primary">{label}</label> : <span className="text-base font-semibold text-primary">{label}</span>}
        {extra && <span className="text-xs text-secondary tabular-nums">{extra}</span>}
      </div>
      {children}
      {error ? <p className="flex gap-1.5 text-sm text-danger-text mt-1.5 leading-normal"><CircleAlert size={14} aria-hidden className="shrink-0 mt-0.5" />{error}</p>
        : help && <p className="text-sm text-secondary mt-1.5 leading-normal">{help}</p>}
    </div>
  )
}

const WidthIcon = ({ pct }: { pct: number }) => (
  <span aria-hidden className="block w-10 h-1.5 rounded-pill bg-current/20 relative">
    <span className="absolute inset-y-0 left-1/2 -translate-x-1/2 rounded-pill bg-current" style={{ width: `${pct}%` }} />
  </span>
)

export type PanelProps = {
  block: EditorBlock
  mode: EditorMode
  lang: 'id' | 'en'
  error: (b: EditorBlock) => string | null
  onChange: (next: (b: EditorBlock) => EditorBlock) => void
}

export default function BlockPanel({ block: b, mode, lang, error, onChange }: PanelProps) {
  const L = EMAIL_LIMITS
  const fileRef = useRef<HTMLInputElement>(null)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const [uploading, setUploading] = useState(false)
  const value = textOf(b, lang)
  const idValue = textOf(b, 'id')
  const patch = (fields: Partial<EditorBlock>) => onChange(x => ({ ...x, fresh: false, ...fields } as EditorBlock))
  const setText = (v: string, max: number) => onChange(x => ({ ...withText(x, lang, v.slice(0, max)), fresh: false }))
  const problem = b.fresh ? null : error(b)
  // Mode English: petunjuk di isian adalah teks Indonesianya.
  const hint = (fallback: string) => (lang === 'en' && idValue ? idValue : fallback)
  // Satu pesan salah per blok; taruh di isian yang dimaksud.
  const isLinkError = !!problem && /[Tt]autan|whitelist|halaman app/.test(problem)
  const textError = problem && !isLinkError ? problem : null

  function bold() {
    const el = textRef.current
    if (!el) return
    const { selectionStart: from, selectionEnd: to } = el
    const picked = value.slice(from, to).trim()
    if (!picked || picked.includes('\n') || value.length + 4 > L.text.max) return
    setText(value.slice(0, from) + value.slice(from, to).replace(picked, `**${picked}**`) + value.slice(to), L.text.max)
  }

  async function pick(file: File) {
    setUploading(true)
    try {
      const ready = await prepareBlockImage(file)
      const fd = new FormData()
      fd.append('file', ready)
      fd.append('purpose', mode === 'email' ? 'email' : 'notification')
      const res = await fetch('/api/admin/blast/upload-image', { method: 'POST', body: fd })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error ?? 'Upload gambar gagal')
      onChange(x => x.type !== 'image' ? x : {
        ...x, fresh: false, rejected: undefined, src: d.url, width: d.width, height: d.height, name: file.name, bytes: ready.size,
        fit: d.width < L.image.stretchMinWidth ? 'original' : x.fit,
      })
    } catch (e) {
      patch({ rejected: e instanceof TypeError ? 'Gagal upload gambar, coba lagi' : (e as Error).message })
    } finally {
      setUploading(false)
    }
  }

  const stretchLabel = mode === 'email' ? 'Selebar email' : 'Selebar layar'

  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-lg font-bold text-primary">{BLOCK_NAMES[b.type]}</h2>

      {b.type === 'header' && (
        <Field label="Judul" htmlFor="blk-title" extra={`${value.length}/${L.header.max}`} error={textError} help={`Minimal ${L.header.min} karakter`}>
          <Textarea id="blk-title" data-first rows={2} value={value} invalid={!!textError} placeholder={hint(mode === 'email' ? 'Tulis judul email' : 'Tulis judul halaman')}
            onChange={e => setText(e.target.value.replace(/\n/g, ' '), L.header.max)} />
        </Field>
      )}

      {b.type === 'text' && <>
        <Field label="Format">
          <Choice label="Format teks" value={b.format} onChange={format => patch({ format } as Partial<EditorBlock>)} options={[
            { value: 'paragraph', label: 'Paragraf', icon: <Text size={16} aria-hidden /> },
            { value: 'bullet', label: 'Bullet', icon: <List size={16} aria-hidden /> },
            { value: 'number', label: 'Nomor', icon: <ListOrdered size={16} aria-hidden /> },
          ]} />
        </Field>
        <Field label="Isi teks" htmlFor="blk-text" extra={`${value.length}/${L.text.max}`} error={textError}>
          <Textarea id="blk-text" data-first ref={textRef} rows={7} value={value} invalid={!!textError}
            placeholder={hint(b.format === 'paragraph' ? (mode === 'email' ? 'Tulis isi email' : 'Tulis isi halaman') : 'Satu poin per baris')}
            onChange={e => setText(e.target.value, L.text.max)} />
          <div className="flex justify-end mt-1.5">
            <Button variant="outline" size="sm" icon={Bold} onClick={bold} title="Pilih kata lalu tebalkan">Tebal</Button>
          </div>
        </Field>
      </>}

      {b.type === 'button' && <>
        <Field label="Teks tombol" htmlFor="blk-label" extra={`${value.length}/${L.button.max}`} error={textError}>
          <Input id="blk-label" data-first value={value} invalid={!!textError} placeholder={hint('Misalnya: Coba sekarang')} onChange={e => setText(e.target.value, L.button.max)} />
        </Field>
        {mode === 'email' ? (
          <Field label="Tautan" htmlFor="blk-url" error={isLinkError ? problem : null}>
            <Input id="blk-url" inputMode="url" autoComplete="off" value={b.target.value} invalid={isLinkError} placeholder="https://"
              onChange={e => patch({ target: { type: 'url', value: e.target.value.slice(0, L.url.max) } } as Partial<EditorBlock>)} />
          </Field>
        ) : (
          <Field label="Saat diketuk" error={isLinkError ? problem : null} help={b.target.type === 'url' ? 'Cuma domain di whitelist' : undefined}>
            <Choice label="Saat diketuk" value={b.target.type} options={[{ value: 'screen', label: 'Halaman app' }, { value: 'url', label: 'Tautan web' }]}
              onChange={type => patch({ target: { type, value: type === 'screen' ? NOTIFICATION_SCREENS[0].key : '' } } as Partial<EditorBlock>)} />
            {b.target.type === 'screen' ? (
              <Select aria-label="Halaman app" className="mt-2" value={b.target.value}
                onChange={e => patch({ target: { type: 'screen', value: e.target.value } } as Partial<EditorBlock>)}>
                {NOTIFICATION_SCREENS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
              </Select>
            ) : (
              <Input aria-label="Tautan web" className="mt-2" inputMode="url" autoComplete="off" placeholder="https://gizku.com" value={b.target.value} invalid={isLinkError}
                onChange={e => patch({ target: { type: 'url', value: e.target.value.trim().slice(0, L.url.max) } } as Partial<EditorBlock>)} />
            )}
          </Field>
        )}
        <Field label="Lebar">
          <Choice label="Lebar tombol" value={b.width} onChange={width => patch({ width } as Partial<EditorBlock>)}
            options={([30, 50, 70, 100] as const).map(w => ({ value: w, label: w === 100 ? 'Penuh' : `${w}%`, icon: <WidthIcon pct={w} /> }))} />
        </Field>
        <Field label="Posisi">
          <Choice label="Posisi tombol" value={b.align} disabled={b.width === 100} onChange={align => patch({ align } as Partial<EditorBlock>)} options={[
            { value: 'left', label: 'Kiri', icon: <AlignLeft size={16} aria-hidden /> },
            { value: 'center', label: 'Tengah', icon: <AlignCenter size={16} aria-hidden /> },
            { value: 'right', label: 'Kanan', icon: <AlignRight size={16} aria-hidden /> },
          ]} />
        </Field>
      </>}

      {b.type === 'image' && <>
        <div>
          {b.src && (
            <div className="flex items-center gap-3 mb-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.src} alt="" className="w-14 h-14 rounded-md object-cover border border-border" />
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-primary truncate">{b.name ?? 'Gambar'}</p>
                <p className="text-secondary">{b.width ? `${b.width} × ${b.height} px` : 'Memuat ukuran…'}{b.bytes ? `, ${Math.max(0.1, b.bytes / 1048576).toFixed(1).replace('.', ',')} MB` : ''}</p>
              </div>
            </div>
          )}
          <Button variant="outline" icon={Upload} loading={uploading} className="w-full" onClick={() => fileRef.current?.click()}>
            {uploading ? 'Mengupload…' : b.src ? 'Ganti gambar' : 'Pilih gambar'}
          </Button>
          <input ref={fileRef} type="file" accept={L.image.types.join(',')} className="hidden" aria-label="Pilih file gambar"
            onChange={e => { const file = e.target.files?.[0]; if (file) pick(file); e.target.value = '' }} />
          <p className="text-sm text-secondary mt-2 leading-normal">JPEG atau PNG, maksimal 5 MB<br />Lebar minimal {L.image.minWidth} px, sisi terpanjang maksimal {L.image.maxSide} px</p>
          {(b.rejected || (problem && !b.src)) && (
            <p role="alert" className="flex gap-1.5 text-sm text-danger-text mt-1.5 leading-normal"><CircleAlert size={14} aria-hidden className="shrink-0 mt-0.5" />{b.rejected || problem}</p>
          )}
        </div>
        {b.src && <>
          <Field label="Ukuran" help={b.width && b.width < L.image.stretchMinWidth ? `${stretchLabel} butuh gambar minimal ${L.image.stretchMinWidth} px` : undefined}>
            <Choice label="Ukuran gambar" value={b.fit} onChange={fit => patch({ fit } as Partial<EditorBlock>)} options={[
              { value: 'stretch', label: stretchLabel, disabled: !!b.width && b.width < L.image.stretchMinWidth },
              { value: 'original', label: 'Ukuran asli' },
            ]} />
          </Field>
          <Field label="Teks pengganti" htmlFor="blk-alt" extra={`${value.length}/${L.alt.max}`} error={textError} help={mode === 'email' ? 'Tampil kalau gambar diblokir' : 'Tampil kalau gambar gagal dimuat'}>
            <Input id="blk-alt" data-first value={value} invalid={!!textError} placeholder={hint('Misalnya: Sepiring nasi goreng')} onChange={e => setText(e.target.value, L.alt.max)} />
          </Field>
          <Field label="Tautan" htmlFor="blk-href" extra="Opsional"
            error={isLinkError ? problem : null}>
            <Input id="blk-href" inputMode="url" autoComplete="off" placeholder="https://" value={b.href ?? ''} invalid={isLinkError}
              onChange={e => patch({ href: e.target.value.slice(0, L.url.max) || null } as Partial<EditorBlock>)} />
          </Field>
        </>}
      </>}
    </div>
  )
}
