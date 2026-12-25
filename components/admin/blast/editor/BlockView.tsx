'use client'
import { Image as ImageIcon } from 'lucide-react'
import GizkuLogo from '@/components/GizkuLogo'
import { cn } from '@/lib/utils'
import { textLines } from '@/lib/blastEmailBlocks'
import { textOf, type EditorBlock, type EditorMode } from './model'

/**
 * Tampilan blok di kanvas editor dan di pratinjau kecil. Warnanya mengikuti email mode terang
 * dan layar app, bukan token backoffice.
 */
type Props = {
  block: EditorBlock
  mode: EditorMode
  lang: 'id' | 'en'
  /** Blok pertama: sudut atas mengikuti kartu email. */
  first?: boolean
  /** Sisi kiri kanan isi: 36 di email desktop, 24 di HP dan app. */
  gutter: number
  narrow?: boolean
}

const rich = (s: string) => s.split(/\*\*([^*\n]+)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))

export function GreenHeader({ brand, title, date, gutter, icon, narrow }: {
  brand: string; title: string; date?: string; gutter: number; icon?: string | null; narrow?: boolean
}) {
  return (
    <div className="bg-[#147a3d] text-white" style={{ padding: `26px ${gutter}px ${date ? 24 : 32}px` }}>
      <p className="flex items-center gap-3 text-lg font-bold">
        {icon
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={icon} alt="" className="w-9 h-9 rounded-full object-cover bg-white" />
          : <GizkuLogo size={36} plain />}
        {brand}
      </p>
      <p className="font-bold mt-6 break-words" style={{ fontSize: narrow ? 27 : 32, lineHeight: narrow ? '33px' : '39px' }}>{title}</p>
      {date && <p className="text-[13px] mt-2 text-white/90">{date}</p>}
    </div>
  )
}

export default function BlockView({ block: b, mode, lang, first, gutter, narrow, brand = 'Gizku', date, icon }: Props & { brand?: string; date?: string; icon?: string | null }) {
  // Mode English: yang belum diterjemahkan tampil redup dengan versi Indonesia.
  const own = textOf(b, lang).trim()
  const value = own || textOf(b, 'id')
  const faded = lang === 'en' && !own
  const empty = !value.trim()
  const dim = faded || (empty && b.type !== 'image') ? 'opacity-55' : undefined

  if (b.type === 'header') {
    return <div className={dim}><GreenHeader brand={brand} date={date} icon={icon} gutter={gutter} narrow={narrow} title={empty ? (mode === 'email' ? 'Judul email' : 'Judul halaman') : value} /></div>
  }
  if (b.type === 'text') {
    const lines = empty ? [b.format === 'paragraph' ? (mode === 'email' ? 'Tulis isi email di sini' : 'Tulis isi halaman di sini') : 'Poin pertama'] : textLines(value)
    return (
      <div className={cn('text-base text-[#1b1f1b] break-words', dim)} style={{ padding: `14px ${gutter}px`, fontSize: 16, lineHeight: '25px' }}>
        {lines.map((l, i) => b.format === 'paragraph'
          ? <p key={i} className={i < lines.length - 1 ? 'mb-3' : undefined}>{rich(l)}</p>
          : (
            <div key={i} className="flex" style={{ paddingBottom: 7 }}>
              <span className="w-7 shrink-0 font-bold text-[#147a3d]">{b.format === 'number' ? `${i + 1}.` : '•'}</span>
              <span className="flex-1 min-w-0">{rich(l)}</span>
            </div>
          ))}
      </div>
    )
  }
  if (b.type === 'button') {
    return (
      <div className={cn('flex', dim)} style={{ padding: `14px ${gutter}px`, justifyContent: { left: 'flex-start', center: 'center', right: 'flex-end' }[b.align] }}>
        <span className="flex items-center justify-center min-h-[50px] rounded-[14px] bg-[#147a3d] px-5 py-2 text-white text-base font-bold text-center" style={{ width: `${b.width}%`, minWidth: 'max-content', maxWidth: '100%' }}>
          {empty ? 'Teks tombol' : value}
        </span>
      </div>
    )
  }
  if (!b.src) {
    return (
      <div style={{ padding: `14px ${gutter}px` }}>
        <div className="h-[140px] rounded-[14px] bg-[#eef0ec] flex flex-col items-center justify-center gap-2 text-sm text-[#5a605a]">
          <ImageIcon size={22} aria-hidden />Belum ada gambar
        </div>
      </div>
    )
  }
  const full = b.fit === 'stretch'
  return (
    <div className="flex justify-center" style={{ padding: full ? 0 : `14px ${gutter}px` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b.src} alt={value || 'Gambar'} className={cn('block h-auto', !full && 'rounded-[14px]', full && first && mode === 'email' && 'rounded-t-[21px]')}
        style={full ? { width: '100%' } : { width: b.width || undefined, maxWidth: '100%' }} />
    </div>
  )
}

/** Isi halaman notifikasi seperti di app, tanpa kontrol. Dipakai pratinjau kecil dan halaman Hasil. */
export function PagePreview({ blocks, title, date, icon }: { blocks: EditorBlock[]; title?: string; date: string; icon?: string | null }) {
  return (
    <div className="bg-white">
      {blocks[0]?.type !== 'header' && <p className="text-[13px] text-[#5a605a] px-5 pt-4">{date}</p>}
      {blocks.map((b, i) => <BlockView key={b.id} block={b} mode="page" lang="id" first={i === 0} gutter={20} narrow date={date} icon={icon} />)}
      {!blocks.length && title && <p className="px-5 py-3 text-base">{title}</p>}
    </div>
  )
}
