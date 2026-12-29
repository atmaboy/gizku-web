'use client'
import { Heading, Image as ImageIcon, Pencil, RectangleHorizontal, Text } from 'lucide-react'
import { Button } from '@/components/admin/ui'
import { BLOCK_NAMES, type BlocksState, type EditorBlock } from '@/components/admin/blast/editor/model'
import { Row } from './parts'

const ICONS = { header: Heading, text: Text, button: RectangleHorizontal, image: ImageIcon }

/** Baris "Isi email" / "Isi halaman": ringkasan blok dan tombol ke editor layar penuh. */
export default function ContentRow({ label, createLabel, href, blocks, state, note, info }: {
  label: string; createLabel: string; href: string; blocks: EditorBlock[]; state: BlocksState; note?: string; info?: React.ReactNode
}) {
  return (
    <Row label={label} info={info}>
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3">
        {blocks.length > 0 && (
          <ul className="list-none m-0 p-0 flex flex-wrap gap-1.5 flex-1 min-w-0">
            {blocks.map(b => {
              const Icon = ICONS[b.type]
              return <li key={b.id} className="flex items-center gap-1.5 rounded-sm bg-success-tint px-2.5 py-1.5 text-sm font-semibold text-brand"><Icon size={14} aria-hidden />{BLOCK_NAMES[b.type]}</li>
            })}
          </ul>
        )}
        <Button variant="outline" size="sm" icon={Pencil} href={href} className={blocks.length ? 'ml-auto' : undefined}>
          {blocks.length ? 'Ubah isi' : createLabel}
        </Button>
      </div>
      {blocks.length > 0 && !state.ok
        ? <p className="text-sm text-danger-text mt-1.5 leading-normal">{state.over ? `Kebanyakan blok. Buka "Ubah isi" dan hapus ${state.over} blok.` : state.incomplete ? `${state.incomplete} blok belum lengkap. Buka "Ubah isi" untuk merapikan.` : 'Versi English belum lengkap.'}</p>
        : note && <p className="text-sm text-secondary mt-1.5 leading-normal">{note}</p>}
    </Row>
  )
}
