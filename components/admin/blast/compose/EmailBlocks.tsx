'use client'
import { useRef, useState } from 'react'
import { AlignLeft, Bold, ChevronDown, ChevronUp, Heading, ImageIcon, Link2, List, Trash2, type LucideIcon } from 'lucide-react'
import { Button, Input, Textarea } from '@/components/admin/ui'
import { BUTTON_LABEL_MAX, IMAGE_ALT_MAX, emailBlockError, type EmailBlock } from '@/lib/blastEmailBlocks'
import { cn } from '@/lib/utils'
import type { BlastForm } from './useBlastForm'

const TYPES: { type: EmailBlock['type']; label: string; icon: LucideIcon }[] = [
  { type: 'text', label: 'Teks', icon: AlignLeft },
  { type: 'heading', label: 'Subjudul', icon: Heading },
  { type: 'list', label: 'Poin', icon: List },
  { type: 'image', label: 'Gambar', icon: ImageIcon },
  { type: 'button', label: 'Tombol', icon: Link2 },
]
const META = Object.fromEntries(TYPES.map(t => [t.type, t])) as Record<EmailBlock['type'], (typeof TYPES)[number]>

const iconButton = 'inline-flex items-center justify-center w-9 h-9 max-lg:w-11 max-lg:h-11 rounded-sm text-ink-900 hover:bg-muted disabled:opacity-35 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600'

/** Isi email disusun per blok; disimpan sebagai teks di kolom body (lib/blastEmailBlocks.ts). */
export default function EmailBlocks({ f }: { f: BlastForm }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const replaceRef = useRef<number | null>(null)
  const fields = useRef(new Map<number, HTMLTextAreaElement>())
  const controls = useRef(new Map<string, HTMLButtonElement>())
  const [announce, setAnnounce] = useState('')

  const pickImage = (id: number | null) => { replaceRef.current = id; fileRef.current?.click() }

  function move(index: number, dir: -1 | 1) {
    const { id, block } = f.emailBlocks[index]
    f.moveEmailBlock(id, dir)
    const to = index + dir
    setAnnounce(`${META[block.type].label} dipindah ke urutan ${to + 1}`)
    // Fokus tetap di tombol yang ditekan; kalau sudah mentok, pindah ke arah sebaliknya.
    const atEdge = dir === -1 ? to === 0 : to === f.emailBlocks.length - 1
    requestAnimationFrame(() => controls.current.get(`${id}:${atEdge ? -dir : dir}`)?.focus())
  }

  /** Tebalkan (atau batalkan tebal) kata yang dipilih di kolom blok. */
  function bold(id: number, value: string, apply: (next: string) => void) {
    const el = fields.current.get(id)
    if (!el) return
    const { selectionStart: a, selectionEnd: b } = el
    const picked = value.slice(a, b)
    if (!picked.trim()) { el.focus(); return }
    const lead = picked.length - picked.trimStart().length
    const tail = picked.length - picked.trimEnd().length
    const start = a + lead, end = b - tail
    const wrapped = value.slice(start - 2, start) === '**' && value.slice(end, end + 2) === '**'
    apply(wrapped
      ? value.slice(0, start - 2) + value.slice(start, end) + value.slice(end + 2)
      : `${value.slice(0, start)}**${value.slice(start, end)}**${value.slice(end)}`)
    const shift = wrapped ? -2 : 2
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + shift, end + shift) })
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-base font-semibold text-primary">Isi email</span>
        <span className={cn('text-xs tabular-nums', f.body.length > f.bodyMax ? 'text-danger-text font-semibold' : 'text-secondary')}>{f.body.length}/{f.bodyMax}</span>
      </div>
      <p aria-live="polite" className="sr-only">{announce}</p>

      {f.emailBlocks.map(({ id, block }, i) => {
        const { label, icon: Icon } = META[block.type]
        const name = `${label}, blok ${i + 1}`
        const set = (next: EmailBlock) => f.updateEmailBlock(id, next)
        // Blok yang baru ditambahkan belum langsung dimarahi: pesan muncul setelah ada yang diisi.
        const touched = block.type === 'button' ? !!(block.label || block.url) : block.type === 'image'
        const error = touched ? emailBlockError(block) : null
        const fieldRef = (el: HTMLTextAreaElement | null) => { if (el) fields.current.set(id, el); else fields.current.delete(id) }
        const boldValue = block.type === 'text' ? block.text : block.type === 'list' ? block.items.join('\n') : null

        return (
          <div key={id} role="group" aria-label={name} className="rounded-md border border-border bg-sunken p-3">
            <div className="flex items-center gap-1 mb-1.5">
              <Icon size={15} aria-hidden className="text-success-text" />
              <span className="flex-1 text-sm font-semibold text-success-text">{label}</span>
              {boldValue !== null && (
                <button type="button" className={iconButton} aria-label={`Tebalkan kata, ${name}`}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => bold(id, boldValue, v => set(block.type === 'list' ? { type: 'list', items: v.split('\n') } : { type: 'text', text: v }))}>
                  <Bold size={15} aria-hidden />
                </button>
              )}
              {([-1, 1] as const).map(dir => (
                <button key={dir} type="button" className={iconButton}
                  ref={el => { if (el) controls.current.set(`${id}:${dir}`, el); else controls.current.delete(`${id}:${dir}`) }}
                  aria-label={`${dir === -1 ? 'Naikkan' : 'Turunkan'} ${name}`}
                  disabled={dir === -1 ? i === 0 : i === f.emailBlocks.length - 1}
                  onClick={() => move(i, dir)}>
                  {dir === -1 ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
                </button>
              ))}
              <button type="button" className={cn(iconButton, 'text-danger-text')} aria-label={`Hapus ${name}`} onClick={() => f.removeEmailBlock(id)}>
                <Trash2 size={15} aria-hidden />
              </button>
            </div>

            {block.type === 'text' && (
              <Textarea ref={fieldRef} rows={3} aria-label={name} value={block.text} placeholder="Tulis paragraf di sini"
                onChange={e => set({ type: 'text', text: e.target.value })} />
            )}
            {block.type === 'heading' && (
              <Input aria-label={name} value={block.text} placeholder="Contoh: Cara mulainya" className="font-semibold"
                onChange={e => set({ type: 'heading', text: e.target.value })} />
            )}
            {block.type === 'list' && (
              <Textarea ref={fieldRef} rows={3} aria-label={`${name}, satu poin per baris`} value={block.items.join('\n')} placeholder="Satu poin per baris"
                onChange={e => set({ type: 'list', items: e.target.value.split('\n') })} />
            )}
            {block.type === 'image' && (
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button type="button" onClick={() => pickImage(id)} aria-label={`Ganti gambar, ${name}`}
                  className="shrink-0 self-start rounded-sm overflow-hidden border border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={block.src} alt="" className="w-28 h-20 object-cover" />
                </button>
                <div className="flex-1 min-w-0 flex flex-col gap-2">
                  <Input aria-label={`Keterangan gambar, ${name}`} value={block.alt} maxLength={IMAGE_ALT_MAX} placeholder="Keterangan gambar (wajib)"
                    onChange={e => set({ ...block, alt: e.target.value })} />
                  <Input type="url" aria-label={`Tautan gambar, ${name}`} value={block.href ?? ''} placeholder="Tautan (opsional)"
                    onChange={e => set({ ...block, href: e.target.value })} />
                </div>
              </div>
            )}
            {block.type === 'button' && (
              <div className="grid grid-cols-1 sm:grid-cols-[2fr_3fr] gap-2">
                <Input aria-label={`Tulisan tombol, ${name}`} value={block.label} maxLength={BUTTON_LABEL_MAX} placeholder="Tulisan tombol" className="font-semibold"
                  onChange={e => set({ ...block, label: e.target.value })} />
                <Input type="url" aria-label={`Tautan tombol, ${name}`} value={block.url} placeholder="https://"
                  onChange={e => set({ ...block, url: e.target.value })} />
              </div>
            )}
            {error && <p className="text-sm text-danger-text mt-1.5">{error}</p>}
          </div>
        )
      })}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-secondary">Tambah</span>
        {TYPES.map(t => (
          <Button key={t.type} variant="outline" size="sm" icon={t.icon}
            loading={t.type === 'image' && f.uploadingImage} disabled={t.type === 'image' && f.uploadingImage}
            onClick={() => (t.type === 'image' ? pickImage(null) : f.addEmailBlock(t.type))}>
            {t.label}
          </Button>
        ))}
      </div>
      <input ref={fileRef} type="file" accept={f.imageTypes.join(',')} className="hidden"
        onChange={e => { const file = e.target.files?.[0]; if (file) f.handleImageFile(file, replaceRef.current); e.target.value = '' }} />
    </div>
  )
}
