'use client'
import { Select } from '@/components/admin/ui'
import { LIMITS } from '@/lib/landing/publish-rules'
import { STICKER_KEYS, type HowCard } from '@/lib/landing/schema'
import { useBuilder, useDraft } from '../BuilderContext'
import { BiField, Group, useBi } from '../fields'
import ImageUploader from '../ImageUploader'
import { DEFAULT_SCREEN_IMAGE } from '@/lib/landing/fallbacks'

const KIND_LABEL: Record<HowCard['kind'], string> = {
  photo: 'Kartu foto', correction: 'Kartu koreksi', remaining: 'Kartu sisa kalori', telegram: 'Kartu Telegram',
}

export default function HowItWorksForm() {
  const { update } = useBuilder()
  const x = useDraft().howItWorks
  const bi = useBi()
  const setCard = (id: string, patch: Partial<HowCard>) =>
    update('howItWorks', { ...x, cards: x.cards.map(c => (c.id === id ? { ...c, ...patch } : c)) })

  return (
    <div className="flex flex-col gap-5">
      <BiField label="Judul" required value={x.title} onChange={title => update('howItWorks', { ...x, title })} max={LIMITS.sectionTitle} />
      {x.cards.map(c => (
        <Group key={c.id} title={KIND_LABEL[c.kind]}>
          <BiField label="Judul kartu" required value={c.title} onChange={title => setCard(c.id, { title })} max={LIMITS.cardTitle} />
          <BiField label="Deskripsi" multiline rows={2} value={c.description} onChange={description => setCard(c.id, { description })} max={LIMITS.cardDescription}
            help={c.kind === 'telegram' ? '{bot} diganti nama bot Telegram.' : undefined} />
          {c.kind === 'correction' && (
            <>
              <BiField label="Contoh pesan pengguna" required value={c.userMessage} onChange={userMessage => setCard(c.id, { userMessage })} max={LIMITS.chat} />
              <BiField label="Contoh balasan" required value={c.reply} onChange={reply => setCard(c.id, { reply })} max={LIMITS.chat} />
            </>
          )}
          {c.kind === 'photo' && (
            <div>
              <p className="text-base font-semibold text-primary mb-1.5">Gambar layar app ({bi.lang === 'en' ? 'English' : 'Indonesia'})</p>
              <ImageUploader
                value={bi.v(c.screenImage)} folder="landing/features" previewClass="w-24 h-44"
                onChange={url => setCard(c.id, { screenImage: bi.s(c.screenImage, url ?? DEFAULT_SCREEN_IMAGE[bi.lang]) })}
                hint="Screenshot Hasil analisa, sekitar 780 × 1760, maksimal 2 MB. Ganti per bahasa lewat tab di atas. Hapus mengembalikan gambar bawaan."
              />
            </div>
          )}
          {c.kind === 'telegram' && (
            <label className="text-base font-semibold text-primary">Stiker
              <Select className="mt-1.5" value={c.sticker ?? ''} onChange={e => setCard(c.id, { sticker: (e.target.value || null) as HowCard['sticker'] })}>
                <option value="">Tanpa stiker</option>
                {STICKER_KEYS.map(k => <option key={k} value={k}>{k.replace(/-/g, ' ')}</option>)}
              </Select>
            </label>
          )}
        </Group>
      ))}
    </div>
  )
}
