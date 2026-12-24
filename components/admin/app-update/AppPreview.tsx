'use client'
/** Pratinjau layar app (desain F1 dan S1) di ukuran 390×844, diperkecil. Hiasan saja, tidak bisa diklik. */
import { ArrowRight, Lock, RefreshCw } from 'lucide-react'
import { VERSION_TOKEN, type UpdateCopy, type UpdateKind, type UpdateLang } from '@/lib/appUpdate'
import { cn } from '@/lib/utils'

const SCALE = 0.6718
const BUTTONS: Record<UpdateLang, { update: string; later: string; help: string; history: string }> = {
  id: { update: 'Update', later: 'Nanti', help: 'Bantuan', history: 'Riwayat' },
  en: { update: 'Update', later: 'Later', help: 'Help', history: 'History' },
}

function AppIcon({ size, radius }: { size: number; radius: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" fill="none" className="block box-border bg-green-600" style={{ borderRadius: radius, padding: size / 10 }}>
      <path d="M116.8,110.9 A48,48 0 1,1 127.3,71.6" stroke="white" strokeWidth="16" strokeLinecap="round" />
      <line x1="112.8" y1="88.8" x2="126.4" y2="92.42" stroke="white" strokeWidth="10" strokeLinecap="round" />
      <path d="M80,80 L80,56 A24,24 0 0,1 100.78,92 Z" fill="var(--accent-tomato)" />
      <path d="M80,80 L100.78,92 A24,24 0 0,1 59.22,92 Z" fill="var(--accent-honey)" />
      <path d="M80,80 L59.22,92 A24,24 0 0,1 80,56 Z" fill="var(--accent-sage)" />
    </svg>
  )
}

const cta = 'h-[52px] rounded-[14px] flex items-center justify-center text-[14px] font-semibold'

function ForceScreen({ lang, copy, current, latest }: { lang: UpdateLang; copy: UpdateCopy; current: string; latest: string }) {
  return (
    <div className="h-full flex flex-col box-border bg-green-50 px-6 pt-16 pb-7">
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <div className="relative">
          <AppIcon size={112} radius={25} />
          <span className="absolute -right-2.5 -bottom-2.5 size-11 rounded-full border-[3px] border-green-50 bg-bark-900 text-white flex items-center justify-center">
            <Lock size={20} />
          </span>
        </div>
        <p className="mt-9 text-[28px] leading-[34px] font-semibold tracking-[-0.5px] text-bark-900 break-words max-w-full">{copy.title}</p>
        <p className="mt-2 max-w-[310px] text-[16px] leading-6 text-clay-600 break-words">{copy.body}</p>
        <div className="mt-6 flex items-center gap-3 text-[16px] font-semibold tabular-nums">
          <span className="text-clay-600">{current}</span>
          <ArrowRight size={18} className="text-green-600" />
          <span className="text-green-700">{latest}</span>
        </div>
      </div>
      <div className={cn(cta, 'bg-green-600 text-white')}>{BUTTONS[lang].update}</div>
      <div className="mt-1.5 h-11 flex items-center justify-center text-[14px] font-medium text-green-700">{BUTTONS[lang].help}</div>
    </div>
  )
}

function SoftScreen({ lang, copy }: { lang: UpdateLang; copy: UpdateCopy }) {
  return (
    <div className="h-full relative bg-surface">
      <div className="px-4 pt-[54px]">
        <p className="h-11 flex items-center justify-center text-[20px] font-semibold text-bark-900">Gizku</p>
        <p className="mt-2 mb-4 text-[24px] font-semibold text-bark-900">{BUTTONS[lang].history}</p>
        {[96, 72, 72, 72].map((h, i) => <div key={i} className="mb-3 rounded-[12px] border border-border bg-sand-50" style={{ height: h }} />)}
      </div>
      {/* Warna dari CSS var tidak bisa diberi /opacity di Tailwind, jadi scrim dibuat terpisah. */}
      <div className="absolute inset-0 bg-bark-900 opacity-30" />
      <div className="absolute inset-0 flex items-end">
        <div className="w-full box-border rounded-t-[24px] bg-surface px-4 pt-2.5 pb-8">
          <div className="w-10 h-1 rounded-full bg-sand-300 mx-auto mb-5" />
          <div className="flex items-center gap-[18px] mb-6">
            <div className="relative shrink-0">
              <AppIcon size={56} radius={13} />
              <span className="absolute -right-[7px] -bottom-[7px] size-[26px] rounded-full border-[3px] border-surface bg-green-600 text-white flex items-center justify-center">
                <RefreshCw size={12} strokeWidth={3} />
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[17px] leading-6 font-semibold text-bark-900 break-words">{copy.title}</p>
              <p className="mt-0.5 text-[14px] leading-5 text-clay-600 break-words">{copy.body}</p>
            </div>
          </div>
          <div className="flex gap-2.5">
            <div className={cn(cta, 'flex-1 border-[1.5px] border-sand-300 text-bark-900')}>{BUTTONS[lang].later}</div>
            <div className={cn(cta, 'flex-[2] bg-green-600 text-white')}>{BUTTONS[lang].update}</div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function AppPreview({ kind, lang, copy, current, latest, full }: {
  kind: UpdateKind; lang: UpdateLang; copy: UpdateCopy; current: string; latest: string; full: boolean
}) {
  const filled = { title: copy.title.replaceAll(VERSION_TOKEN, latest), body: copy.body.replaceAll(VERSION_TOKEN, latest) }
  const offset = full ? 0 : kind === 'force' ? -150 : -345
  return (
    <div
      role="img"
      aria-label={`Pratinjau ${kind === 'force' ? 'force' : 'soft'} update: ${filled.title}. ${filled.body}`}
      className="w-[262px] overflow-hidden rounded-[12px] border border-border-strong bg-surface pointer-events-none select-none"
      style={{ height: full ? 567 : 222 }}
    >
      <div aria-hidden className="w-[390px] h-[844px] origin-top-left" style={{ transform: `translateY(${offset}px) scale(${SCALE})` }}>
        {kind === 'force'
          ? <ForceScreen lang={lang} copy={filled} current={current} latest={latest} />
          : <SoftScreen lang={lang} copy={filled} />}
      </div>
    </div>
  )
}
