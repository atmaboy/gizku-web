'use client'

import { useTranslation } from '@/lib/i18n/LanguageContext'
import ExpandableText from './ExpandableText'
import MacroBar from './MacroBar'
import { formatKcal, formatNumber, type Language } from './format'

/** Kartu hijau: total kalori, skor gizi, asal kalori, dan penilaian AI. Satu per layar. */
export default function NutritionSummaryCard({ total, healthScore, assessment }: {
  total: { calories: number; protein: number; carbs: number; fat: number }
  healthScore?: number
  assessment?: string
}) {
  const { t, language } = useTranslation()
  const lang = language as Language
  return (
    <section className="rounded-[22px] bg-brand text-onbrand p-[18px] flex flex-col gap-3.5">
      <div className="flex items-end justify-between gap-2 flex-wrap">
        <div>
          <div className="text-sm opacity-90">{t('captureModal.totalCalories')}</div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[44px] leading-[52px] font-bold tracking-tight">{formatKcal(total.calories, lang)}</span>
            <span className="text-base opacity-90">{t('captureModal.kkalSuffix')}</span>
          </div>
        </div>
        {!!healthScore && (
          <span className="mb-1.5 rounded-sm bg-accent text-accent-on text-xs font-bold px-2.5 py-1.5">
            {t('captureModal.nutritionScore', { score: healthScore })}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="text-xs opacity-90">{t('captureModal.calorieSources')}</div>
        <MacroBar total={total} onDark />
        <div className="flex gap-2">
          {(['protein', 'carbs', 'fat'] as const).map(key => (
            <div key={key} className="flex-1">
              <div className="flex items-center gap-1.5 text-xs opacity-90">
                <span className="w-2 h-2 rounded-full" style={{ background: `var(--color-${key}-on-dark)` }} />
                {t(`captureModal.${key}`)}
              </div>
              <div className="text-md font-bold">{formatNumber(total[key], lang)} g</div>
            </div>
          ))}
        </div>
      </div>

      {assessment && (
        <div className="border-t pt-2" style={{ borderColor: 'var(--color-bg-inverse-raised)' }}>
          <ExpandableText text={assessment} lines={2} iconColor="var(--color-text-onbrand)" className="text-sm leading-5" />
        </div>
      )}
    </section>
  )
}
