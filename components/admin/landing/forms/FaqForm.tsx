'use client'
import { Input, SegmentedControl } from '@/components/admin/ui'
import RichTextEditor from '@/components/admin/RichTextEditor'
import { htmlTextLength } from '@/lib/landing/format'
import { LIMITS } from '@/lib/landing/publish-rules'
import { newId, type Faq, type FaqItem } from '@/lib/landing/schema'
import { useBuilder, useDraft } from '../BuilderContext'
import { AddButton, BiField, CharCounter, ItemCard, ListHeader, RemoveButton, StatusPill, TextField, useBi, useOpenItem } from '../fields'
import { tx } from '@/lib/landing/text'
import SortableList, { DragHandle } from '../SortableList'

export default function FaqForm() {
  const { update } = useBuilder()
  const c = useDraft()
  const bi = useBi()
  const x = c.faq
  const set = (patch: Partial<Faq>) => update('faq', { ...x, ...patch })
  const setItem = (id: string, patch: Partial<FaqItem>) => set({ items: x.items.map(i => (i.id === id ? { ...i, ...patch } : i)) })
  const { open, toggle, setOpen } = useOpenItem(x.items[0]?.id ?? null)
  const draftCount = x.items.filter(i => i.status === 'draft').length

  return (
    <div className="flex flex-col gap-5">
      <BiField label="Judul" required value={x.title} onChange={title => set({ title })} max={LIMITS.sectionTitle} />
      <BiField label="Kalimat bantuan" value={x.help} onChange={help => set({ help })} max={LIMITS.sectionSubtitle} />
      <TextField label="Email bantuan" mono value={x.email} onChange={email => set({ email })} placeholder="support@gizku.com" />

      <div className="flex flex-col gap-3">
        <ListHeader
          title="Pertanyaan" count={x.items.length}
          action={<AddButton onClick={() => {
            const it: FaqItem = { id: newId('faq'), question: tx(''), answerHtml: tx(''), openDefault: false, status: 'draft' }
            set({ items: [...x.items, it] })
            setOpen(it.id)
          }}>Tambah pertanyaan</AddButton>}
        />
        <SortableList
          items={x.items}
          getId={i => i.id}
          onReorder={items => set({ items })}
          className="flex flex-col gap-2.5"
          renderItem={(it, handle, i) => {
            const isOpen = open === it.id
            const len = htmlTextLength(bi.v(it.answerHtml))
            return (
              <ItemCard
                open={isOpen}
                onToggle={() => toggle(it.id)}
                handle={<DragHandle label={`Urutkan pertanyaan ${i + 1}`} {...handle} />}
                title={isOpen ? `Pertanyaan ${i + 1}` : (bi.v(it.question) || it.question.id || 'Pertanyaan baru')}
                trailing={<StatusPill status={it.status} />}
              >
                <div>
                  <label htmlFor={`q-${it.id}`} className="sr-only">Pertanyaan</label>
                  <Input id={`q-${it.id}`} value={bi.v(it.question)} placeholder={bi.lang === 'en' ? it.question.id : 'Tulis pertanyaan'} className="font-semibold" invalid={bi.v(it.question).length > LIMITS.question} onChange={e => setItem(it.id, { question: bi.s(it.question, e.target.value) })} />
                </div>
                <RichTextEditor
                  compact
                  value={bi.v(it.answerHtml)}
                  resetKey={`${it.id}-${bi.lang}`}
                  onChange={html => setItem(it.id, { answerHtml: bi.s(it.answerHtml, html) })}
                  placeholder="Tulis jawaban…"
                  ariaLabel={`Jawaban untuk ${it.question.id || 'pertanyaan'}`}
                  aside={<CharCounter n={len} max={LIMITS.answer} />}
                />
                <label className="flex items-center gap-2.5 text-base text-primary cursor-pointer min-h-11">
                  <input type="checkbox" className="w-4 h-4 accent-[var(--green-700)]" checked={it.openDefault} onChange={e => setItem(it.id, { openDefault: e.target.checked })} />
                  Terbuka saat halaman dimuat
                </label>
                <div className="flex items-center justify-between gap-3">
                  <SegmentedControl
                    ariaLabel="Status pertanyaan" size="sm" mobileGrid={false}
                    value={it.status}
                    onChange={status => setItem(it.id, { status })}
                    options={[{ value: 'live', label: 'Tayang' }, { value: 'draft', label: 'Draf' }]}
                  />
                  <RemoveButton label={`Hapus pertanyaan ${i + 1}`} onClick={() => set({ items: x.items.filter(q => q.id !== it.id) })} />
                </div>
              </ItemCard>
            )
          }}
        />
        <p className="text-sm text-secondary leading-normal">
          Pertanyaan berstatus Tayang juga dikirim sebagai structured data FAQPage, jadi bisa muncul di hasil pencarian Google.
          {draftCount > 0 && <> {draftCount} pertanyaan berstatus Draf tidak ditampilkan.</>}
        </p>
      </div>
    </div>
  )
}
