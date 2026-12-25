'use client'

import { useEffect, useState } from 'react'
import Button from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import type { Language } from '@/components/meal/format'
import lines from './menganalisa.json'

const shuffled = () => {
  const order = lines.kalimat.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

/**
 * Layar tunggu analisa. Persennya perkiraan waktu (mendekati 95%), baru 100% saat hasil datang (`done`).
 * Kalimat berganti tiap 3 detik, tanpa pengulangan sebelum semuanya keluar.
 */
export default function AnalyzingView({ done, onCancel }: { done: boolean; onCancel: () => void }) {
  const { t, language } = useTranslation()
  const lang = language as Language
  const [seconds, setSeconds] = useState(0)
  const [line, setLine] = useState(0)
  const [order] = useState(shuffled)

  useEffect(() => {
    const timer = setInterval(() => setSeconds(s => s + 0.25), 250)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => setLine(n => (n + 1) % order.length), 3000)
    return () => clearInterval(timer)
  }, [order])

  const percent = done ? 100 : Math.round(95 * (1 - Math.exp(-seconds / 8)))
  const text = done ? lines.selesai[lang] : lines.kalimat[order[line]][lang]

  return (
    <div className="flex-1 flex flex-col px-4" style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}>
      <div className="flex-1 flex flex-col items-center justify-center gap-[18px] text-center">
        <PageLoader label={t('captureModal.a11yAnalyzing')} hideLabel />
        <div className="text-lg font-semibold text-primary" role="status">{lines.judul[lang]}</div>
        <div className="flex items-center gap-4 w-full max-w-[260px]" aria-hidden>
          <div className="flex-1 h-2 rounded-pill bg-muted overflow-hidden">
            <div className="h-2 rounded-pill bg-brand transition-[width] duration-300" style={{ width: `${percent}%` }} />
          </div>
          <span className="min-w-11 text-right text-base font-bold text-primary">{percent}%</span>
        </div>
        <p className="min-h-11 max-w-[280px] text-sm leading-5 text-secondary" aria-hidden>{text}</p>
      </div>
      {done ? <div className="h-[52px]" /> : <Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>}
    </div>
  )
}
