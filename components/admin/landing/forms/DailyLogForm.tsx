'use client'
import { LIMITS } from '@/lib/landing/publish-rules'
import { useBuilder, useDraft } from '../BuilderContext'
import { BiField } from '../fields'

export default function DailyLogForm() {
  const { update } = useBuilder()
  const x = useDraft().dailyLog
  return (
    <div className="flex flex-col gap-5">
      <BiField label="Judul" required value={x.title} onChange={title => update('dailyLog', { ...x, title })} max={LIMITS.sectionTitle} />
      <BiField label="Deskripsi" multiline rows={3} value={x.description} onChange={description => update('dailyLog', { ...x, description })} max={LIMITS.sectionSubtitle} />
      <p className="text-sm text-secondary leading-normal">Daftar makanan, total, dan batang makro di section ini mengikuti isi piring di Hero.</p>
    </div>
  )
}
