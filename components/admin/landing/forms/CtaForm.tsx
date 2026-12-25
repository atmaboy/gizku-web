'use client'
import { TrackedLink } from '@/components/admin/ui'
import { LIMITS } from '@/lib/landing/publish-rules'
import type { Cta } from '@/lib/landing/schema'
import { useBuilder, useDraft } from '../BuilderContext'
import { BiField, LinkField, ToggleCard } from '../fields'

export default function CtaForm() {
  const { update } = useBuilder()
  const c = useDraft()
  const x = c.cta
  const set = (patch: Partial<Cta>) => update('cta', { ...x, ...patch })

  return (
    <div className="flex flex-col gap-5">
      <BiField label="Judul" required value={x.title} onChange={title => set({ title })} max={LIMITS.ctaTitle} />
      <LinkField label="Tautan di bawah badge" value={x.link} onChange={link => set({ link })} sectionHidden={k => !c.visibility[k]} />
      <ToggleCard checked={x.showBadges} onChange={showBadges => set({ showBadges })} label="Tampilkan badge download" />
      <TrackedLink href="/admin/landing/settings" className="text-base font-semibold text-link hover:underline self-start">Ubah status dan tautan toko di Pengaturan global</TrackedLink>
    </div>
  )
}
