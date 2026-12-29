'use client'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, ChevronUp, Copy, Heading, Image as ImageIcon, Monitor, Plus, RectangleHorizontal, Smartphone, Text, Trash2, X } from 'lucide-react'
import { Button, Modal } from '@/components/admin/ui'
import { cn } from '@/lib/utils'
import type { WhitelistEntry } from '@/lib/notificationLinks'
import BlockView from './BlockView'
import BlockPanel from './BlockPanel'
import {
  BLOCK_NAMES, MAX_BLOCKS, blockError, blocksState, englishError, fingerprint, newBlock, nextId,
  type BlockType, type EditorBlock, type EditorMode,
} from './model'

type Props = {
  mode: EditorMode
  initial: EditorBlock[]
  whitelist: WhitelistEntry[]
  /** Email: nama dan alamat pengirim. */
  sender?: { label: string; address: string }
  /** Halaman notifikasi: ikon khusus dari blast. */
  icon?: string | null
  onSave: (blocks: EditorBlock[]) => void
  onClose: () => void
}

const TYPES: { type: BlockType; icon: typeof Text }[] = [
  { type: 'header', icon: Heading }, { type: 'text', icon: Text }, { type: 'button', icon: RectangleHorizontal }, { type: 'image', icon: ImageIcon },
]

function Segment<T extends string>({ label, value, options, onChange, className }: {
  label: string; value: T; options: { value: T; label: string; icon?: React.ReactNode }[]; onChange: (v: T) => void; className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex gap-1 rounded-md bg-muted p-1', className)}>
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn('min-h-10 rounded-sm px-3.5 flex items-center gap-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
            value === o.value ? 'bg-brand text-white' : 'text-ink-900 hover:bg-surface')}>
          {o.icon}{o.label}
        </button>
      ))}
    </div>
  )
}

/** Editor blok layar penuh, dipakai email blast dan isi halaman notifikasi. */
export default function BlockEditor({ mode, initial, whitelist, sender, icon, onSave, onClose }: Props) {
  const [blocks, setBlocks] = useState<EditorBlock[]>(initial)
  const [selected, setSelected] = useState<number | null>(null)
  /** Posisi tempat blok baru akan masuk; null = pilihan jenis blok tertutup. */
  const [adding, setAdding] = useState<number | null>(initial.length ? null : 0)
  const [device, setDevice] = useState<'desktop' | 'hp'>('desktop')
  const [lang, setLang] = useState<'id' | 'en'>('id')
  const [leaving, setLeaving] = useState(false)
  const [start] = useState(() => fingerprint(initial))
  const panel = useRef<HTMLElement>(null)

  useEffect(() => {
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [])

  const email = mode === 'email'
  const title = email ? 'Isi email' : 'Isi halaman'
  const state = blocksState(blocks, mode, whitelist)
  const current = blocks.find(b => b.id === selected) ?? null
  const index = current ? blocks.indexOf(current) : -1
  const full = blocks.length >= MAX_BLOCKS
  const hasHeader = blocks.some(b => b.type === 'header')
  const hasEnglish = blocks.some(b => b.en.trim())
  const narrow = email ? device === 'hp' : true
  const gutter = email ? (device === 'hp' ? 24 : 36) : 20
  const errorOf = (b: EditorBlock) => (mode === 'page' && lang === 'en' ? (hasEnglish ? englishError(b, whitelist) : null) : blockError(b, mode, whitelist))
  const now = new Date()
  const date = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'id-ID', { dateStyle: 'full', timeStyle: 'short' }).format(now)

  const status = !blocks.length ? 'Tambah minimal 1 blok'
    : state.over ? `Maksimal ${MAX_BLOCKS} blok, hapus ${state.over} dulu`
    : state.incomplete ? `${state.incomplete} blok belum lengkap`
    : state.englishIncomplete ? 'Versi English belum lengkap'
    : lang === 'en' && !hasEnglish ? 'English kosong, dikirim versi Indonesia'
    : full ? 'Hapus satu blok untuk menambah yang baru' : ''

  const focusFirst = () => setTimeout(() => panel.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true }), 60)
  const select = (id: number) => { setSelected(id); setAdding(null); focusFirst() }

  function insert(type: BlockType) {
    const b = newBlock(type, mode)
    const at = type === 'header' ? 0 : Math.max(adding ?? blocks.length, hasHeader ? 1 : 0)
    setBlocks(prev => [...prev.slice(0, at), b, ...prev.slice(at)])
    select(b.id)
  }
  function move(dir: -1 | 1) {
    setBlocks(prev => {
      const next = [...prev]
      ;[next[index], next[index + dir]] = [next[index + dir], next[index]]
      return next
    })
  }
  function duplicate() {
    if (!current) return
    const copy = { ...current, id: nextId() }
    setBlocks(prev => [...prev.slice(0, index + 1), copy, ...prev.slice(index + 1)])
    setSelected(copy.id)
  }
  function remove() {
    setBlocks(prev => prev.filter(b => b.id !== selected))
    setSelected(null)
    setAdding(blocks.length === 1 ? 0 : null)
  }
  const leave = () => (fingerprint(blocks) === start ? onClose() : setLeaving(true))

  const tools = current && [
    { label: 'Naikkan blok', icon: ChevronUp, off: current.type === 'header' || index <= (hasHeader ? 1 : 0), run: () => move(-1) },
    { label: 'Turunkan blok', icon: ChevronDown, off: current.type === 'header' || index === blocks.length - 1, run: () => move(1) },
    { label: 'Gandakan blok', icon: Copy, off: current.type === 'header' || full, run: duplicate },
    { label: 'Hapus blok', icon: Trash2, off: false, run: remove, danger: true },
  ]
  const toolbar = (className: string) => tools && (
    <div role="toolbar" aria-label="Atur blok" className={className}>
      {tools.map(t => (
        <button key={t.label} type="button" aria-label={t.label} title={t.label} disabled={t.off} onClick={t.run}
          className={cn('w-10 h-10 rounded-sm flex items-center justify-center hover:bg-muted disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
            t.danger ? 'text-danger-text' : 'text-ink-900')}>
          <t.icon size={17} aria-hidden />
        </button>
      ))}
    </div>
  )

  const picker = (
    <div className="rounded-[14px] border-2 border-dashed border-[#a8d5b8] bg-[#f4faf6] p-3" style={{ margin: `14px ${gutter}px` }}>
      <div className="flex justify-between items-center mb-2">
        <p className="text-sm font-bold text-[#1b1f1b]">Pilih jenis blok</p>
        {blocks.length > 0 && <button type="button" onClick={() => setAdding(null)} className="text-sm font-semibold text-link px-1">Tidak jadi</button>}
      </div>
      <div className={cn('grid gap-2', narrow ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4')}>
        {TYPES.map(t => {
          const off = t.type === 'header' && hasHeader
          return (
            <button key={t.type} type="button" disabled={off} onClick={() => insert(t.type)}
              className={cn('min-h-[72px] rounded-md border flex flex-col items-center justify-center gap-1.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600',
                off ? 'bg-[#f5f6f4] text-[#8b918a] border-[#e3e6e1]' : 'bg-white text-[#1b1f1b] border-[#d5dad3] hover:border-[#147a3d]')}>
              <t.icon size={18} aria-hidden />{BLOCK_NAMES[t.type]}
              {off && <span className="sr-only">, header cuma boleh satu</span>}
            </button>
          )
        })}
      </div>
    </div>
  )

  const plus = (at: number, edge: 'top' | 'bottom') => (
    <button type="button" aria-label={edge === 'top' ? 'Tambah blok di atas' : 'Tambah blok di bawah'} onClick={() => { setAdding(at); setSelected(null) }}
      className={cn('absolute left-1/2 -translate-x-1/2 z-10 w-8 h-8 rounded-full bg-[#1a5fb8] text-white border-2 border-white flex items-center justify-center',
        edge === 'top' ? '-top-4' : '-bottom-4')}>
      <Plus size={16} aria-hidden />
    </button>
  )

  const list = (
    <>
      {blocks.map((b, i) => {
        const on = b.id === selected
        const bad = !on && !b.fresh && !!errorOf(b)
        return (
          <div key={b.id}>
            {adding === i && !full && picker}
            <div className={cn('relative', on && 'z-10')}>
              <div role="button" tabIndex={0} aria-pressed={on} aria-label={`Pilih ${BLOCK_NAMES[b.type]}, blok ${i + 1} dari ${blocks.length}`}
                onClick={() => select(b.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(b.id) } }}
                className={cn('cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600', i === 0 && email && 'rounded-t-[21px]', on && 'ring-[3px] ring-[#1a5fb8]')}>
                <BlockView block={b} mode={mode} lang={lang} first={i === 0} gutter={gutter} narrow={narrow}
                  brand={email ? sender?.label : 'Gizku'} date={email ? undefined : date} icon={icon} />
              </div>
              {bad && <span title="Blok belum lengkap" className="absolute top-2 right-2 w-3 h-3 rounded-full bg-danger-text border-2 border-white"><span className="sr-only">Blok {i + 1} belum lengkap</span></span>}
              {on && !full && b.type !== 'header' && plus(i, 'top')}
              {on && !full && i < blocks.length - 1 && plus(i + 1, 'bottom')}
              {on && toolbar('max-[1099px]:hidden absolute top-0 left-[calc(100%+14px)] flex flex-col gap-1 rounded-md bg-surface p-1 shadow-md border border-border')}
            </div>
          </div>
        )
      })}
      {!full && (adding === blocks.length ? picker : (
        <button type="button" onClick={() => { setAdding(blocks.length); setSelected(null) }}
          className="block rounded-[14px] border-2 border-dashed border-[#a8d5b8] bg-[#f4faf6] py-3 text-base font-bold text-[#0e6331] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          style={{ margin: `14px ${gutter}px`, width: `calc(100% - ${gutter * 2}px)` }}>
          <Plus size={16} aria-hidden className="inline mr-2 -mt-0.5" />Tambah blok
        </button>
      ))}
    </>
  )

  return (
    <div role="region" aria-label={title} className="fixed inset-0 z-[95] flex flex-col bg-page">
      <header className="shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 bg-surface border-b border-border px-3 sm:px-5 py-2 min-h-[68px]">
        <div className="flex items-center gap-2 min-w-0">
          <button type="button" aria-label="Kembali" onClick={leave} className="w-11 h-11 flex items-center justify-center rounded-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
            <ArrowLeft size={20} aria-hidden />
          </button>
          <h1 className="text-xl font-bold text-primary whitespace-nowrap">{title}</h1>
          <span aria-hidden className="hidden md:flex gap-1 ml-3">
            {Array.from({ length: MAX_BLOCKS }, (_, i) => <span key={i} className={cn('w-5 h-2 rounded-pill', i < blocks.length ? 'bg-brand' : 'bg-grey-300')} />)}
          </span>
          <span className="text-sm text-secondary tabular-nums whitespace-nowrap">{blocks.length} dari {MAX_BLOCKS} blok</span>
        </div>
        <div className="mx-auto">
          {email ? (
            <Segment label="Ukuran pratinjau" value={device} onChange={setDevice} className="max-[899px]:hidden"
              options={[{ value: 'desktop', label: 'Desktop', icon: <Monitor size={16} aria-hidden /> }, { value: 'hp', label: 'HP', icon: <Smartphone size={16} aria-hidden /> }]} />
          ) : (
            <Segment label="Bahasa" value={lang} onChange={setLang} options={[{ value: 'id', label: 'Indonesia' }, { value: 'en', label: 'English' }]} />
          )}
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <span role="status" className="text-sm text-secondary max-w-[260px] leading-snug">{status}</span>
          <Button variant="outline" onClick={leave}>Batal</Button>
          <Button onClick={() => onSave(blocks.map(b => ({ ...b, fresh: false })))} disabled={!state.ok}>Simpan isi</Button>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex">
        <main className={cn('flex-1 min-w-0 overflow-y-auto px-3 py-8', (current) && 'max-[899px]:pb-[64dvh]')}>
          {email ? (
            <div className="mx-auto w-full" style={{ maxWidth: device === 'hp' ? 390 : 560 }}>
              <div className="rounded-[21px] bg-white border border-[#e3e6e1] pt-px">
                <div className="-mt-px">{list}</div>
                <div style={{ padding: `14px ${gutter}px 30px` }}>
                  <p className="border-t border-[#e3e6e1] pt-4 text-sm text-[#5a605a] leading-relaxed">
                    Tidak mau menerima email seperti ini lagi? Tulis ke <span className="underline text-link">support@gizku.com</span>.
                  </p>
                </div>
              </div>
              <p className="text-center text-sm text-secondary mt-5">{sender?.label} · {sender?.address}</p>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[406px] rounded-[44px] border-8 border-ink-900 bg-white min-h-[800px] pb-6">
              <div className="relative flex items-center justify-center h-[72px] border-b border-[#e3e6e1]">
                <ArrowLeft size={20} aria-hidden className="absolute left-5 text-[#1b1f1b]" />
                <p className="text-lg font-bold text-[#1b1f1b]">{lang === 'en' ? 'Notifications' : 'Notifikasi'}</p>
              </div>
              {!hasHeader && blocks.length > 0 && <p className="text-[13px] text-[#5a605a] px-5" style={{ paddingTop: 14 }}>{date}</p>}
              {list}
            </div>
          )}
        </main>

        <aside ref={panel} aria-label="Pengaturan blok" className={cn(
          'bg-surface overflow-y-auto p-6',
          'min-[900px]:w-[348px] min-[900px]:shrink-0 min-[900px]:border-l min-[900px]:border-border',
          'max-[899px]:fixed max-[899px]:inset-x-0 max-[899px]:bottom-0 max-[899px]:max-h-[62dvh] max-[899px]:rounded-t-[20px] max-[899px]:shadow-[0_-8px_28px_rgba(0,0,0,0.18)] max-[899px]:z-20 max-[899px]:p-4',
          !current && 'max-[899px]:hidden',
        )}>
          {current ? <>
            <div className="min-[1100px]:hidden flex items-center justify-between gap-2 mb-3">
              {toolbar('flex gap-1')}
              <button type="button" aria-label="Tutup pengaturan" onClick={() => setSelected(null)} className="min-[900px]:hidden w-11 h-11 flex items-center justify-center rounded-sm hover:bg-muted">
                <X size={18} aria-hidden />
              </button>
            </div>
            <BlockPanel key={`${current.id}-${lang}`} block={current} mode={mode} lang={lang} error={errorOf}
              onChange={next => setBlocks(prev => prev.map(b => (b.id === current.id ? next(b) : b)))} />
          </> : <>
            <h2 className="text-lg font-bold text-primary">{blocks.length ? 'Pengaturan blok' : 'Belum ada blok'}</h2>
            <p className="text-base text-secondary mt-4 leading-normal">
              {blocks.length ? `Klik salah satu blok di ${email ? 'email' : 'halaman'} untuk mengubahnya.` : 'Pilih jenis blok di sebelah kiri. Header boleh dilewati.'}
            </p>
          </>}
        </aside>
      </div>

      <Modal open={leaving} onClose={() => setLeaving(false)} title="Buang perubahan?" size="sm" footer={<>
        <Button variant="outline" onClick={() => setLeaving(false)}>Lanjut mengubah</Button>
        <Button variant="danger" onClick={onClose}>Buang</Button>
      </>}>
        <p className="text-base text-ink-900 leading-normal">Perubahan di {title.toLowerCase()} belum disimpan.</p>
      </Modal>
    </div>
  )
}
