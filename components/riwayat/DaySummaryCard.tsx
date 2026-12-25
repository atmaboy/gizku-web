'use client'

import { useTranslation } from '@/lib/i18n/LanguageContext'
import { IconCheck } from '@/components/ui/icons'
import { fmtDateLong, localeFor } from '@/components/meal/format'
import type { DayHistory } from './types'

const RING = 108
const STROKE = 12
const RADIUS = (RING - STROKE) / 2
const LENGTH = 2 * Math.PI * RADIUS

function TargetRing({ kcal, target }: { kcal: number; target: number }) {
  const ratio = kcal / target
  const filled = Math.min(1, ratio)
  return (
    <div className="relative shrink-0 flex items-center justify-center" style={{ width: RING, height: RING }}>
      <svg width={RING} height={RING} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={RING / 2} cy={RING / 2} r={RADIUS} fill="none" strokeWidth={STROKE} stroke="var(--color-bg-inverse-raised)" />
        {filled > 0 && (
          <circle cx={RING / 2} cy={RING / 2} r={RADIUS} fill="none" strokeWidth={STROKE} strokeLinecap="round"
            stroke={ratio > 1 ? 'var(--color-chart-over)' : 'var(--color-bg-accent)'}
            strokeDasharray={`${LENGTH * filled} ${LENGTH}`} />
        )}
      </svg>
      <span className="text-xl font-bold">{Math.round(ratio * 100)}%</span>
    </div>
  )
}

/** Kartu hijau Riwayat: kalori hari itu, ring target, makro, dan penanda Senin sampai Minggu. */
export default function DaySummaryCard({ day }: { day: DayHistory }) {
  const { t, language } = useTranslation()
  const locale = localeFor(language)
  const { summary, targetKcal, week, date } = day
  const kcal = Math.round(summary.totalCalories)
  const macros = [
    { key: 'protein', grams: summary.totalProtein },
    { key: 'carbs', grams: summary.totalCarbs },
    { key: 'fat', grams: summary.totalFat },
  ]
  const logged = week.filter(d => d.logged).length

  return (
    <section className="rounded-[22px] bg-brand text-onbrand p-5 mb-4">
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-sm opacity-90">{fmtDateLong(date, locale)}</div>
          <div className="text-[52px] leading-[60px] font-bold tracking-tight">{kcal.toLocaleString(locale)}</div>
          <div className="text-sm opacity-90">
            {targetKcal ? t('riwayat.ofTarget', { target: targetKcal.toLocaleString(locale) }) : t('riwayat.kkalLabel')}
          </div>
        </div>
        {targetKcal ? <TargetRing kcal={kcal} target={targetKcal} /> : null}
      </div>

      <div className="flex gap-2.5 mt-5">
        {macros.map(m => (
          <div key={m.key} className="flex-1">
            <div className="flex items-center gap-1.5 text-xs opacity-90">
              <span className="w-2 h-2 rounded-full" style={{ background: `var(--color-${m.key}-on-dark)` }} />
              {t(`riwayat.${m.key}`)}
            </div>
            <div className="text-lg font-bold mt-0.5">{Math.round(m.grams).toLocaleString(locale)} g</div>
          </div>
        ))}
      </div>

      {week.length > 0 && (
        <div className="flex mt-[18px]" role="img" aria-label={t('riwayat.weekLabel', { count: logged })}>
          {week.map(d => (
            <div key={d.date} className="flex-1 flex flex-col items-center gap-2 min-h-9" aria-hidden>
              <span className={`text-xs ${d.date === date ? 'font-bold' : 'opacity-90'}`}>
                {new Date(d.date + 'T00:00:00').toLocaleDateString(locale, { weekday: 'narrow' })}
              </span>
              {d.logged
                ? <IconCheck size={14} color="var(--color-icon-onbrand)" />
                : <span className="w-1.5 h-1.5 rounded-full mt-1" style={{ background: 'var(--color-chart-under)' }} />}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
