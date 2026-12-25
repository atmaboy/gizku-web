'use client'

import { IconEdit, IconInfo } from '@/components/ui/icons'
import Button from '@/components/ui/Button'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import { pickLocalizedText } from '@/lib/i18n/localizedAnalysis'
import NutritionSummaryCard from '@/components/meal/NutritionSummaryCard'
import DishList from '@/components/meal/DishList'
import MealDateRow from '@/components/meal/MealDateRow'
import ExpandableText from '@/components/meal/ExpandableText'
import FlaggedPhotoCard, { flaggedSource } from './FlaggedPhotoCard'
import type { AnalysisResult } from './types'

export default function ResultView({ result, imageDataUrl, capturedAt, saving, saveFailed, canRetake, onRetrySave, onEdit, onCorrect, onRetake, onDone }: {
  result: AnalysisResult
  imageDataUrl: string
  capturedAt: string
  saving: boolean
  saveFailed: boolean
  canRetake: boolean
  onRetrySave: () => void
  onEdit: (index?: number) => void
  onCorrect: () => void
  onRetake: () => void
  onDone: () => void
}) {
  const { t, language } = useTranslation()
  const flagged = flaggedSource(result.imageSource)
  const title = result.dishes.map(d => d.name).filter(Boolean).join(', ')

  return (
    <>
      <div className="flex-1 overflow-auto p-4 pb-6 flex flex-col gap-3">
        {imageDataUrl && (
          <div className="relative h-[180px] shrink-0 rounded-[18px] overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageDataUrl} alt="" className="w-full h-full object-cover" />
            {saving ? (
              <span className="absolute left-2.5 bottom-2.5 rounded-sm bg-toast text-white text-xs font-semibold px-2.5 py-1.5">{t('captureModal.savingBadge')}</span>
            ) : saveFailed ? (
              <button type="button" onClick={onRetrySave} className="absolute left-2.5 bottom-2.5 min-h-11 rounded-sm bg-danger text-white text-xs font-semibold px-3 cursor-pointer">
                {t('captureModal.saveFailedBadge')}
              </button>
            ) : null}
          </div>
        )}

        {title && <ExpandableText text={title} lines={1} className="text-lg font-semibold text-primary shrink-0" />}
        {capturedAt && <MealDateRow date={capturedAt} />}

        <div className="shrink-0">
          <NutritionSummaryCard
            total={result.total}
            healthScore={result.healthScore}
            assessment={pickLocalizedText(result.assessment, result.assessmentEn, language)}
          />
        </div>

        <div className="flex items-center justify-between mt-1">
          <h3 className="text-base font-semibold text-primary">{t('captureModal.menuCount', { count: result.dishes.length })}</h3>
          <button type="button" onClick={() => onEdit()} className="flex items-center gap-1.5 min-h-11 px-1 text-base font-semibold text-link cursor-pointer">
            <IconEdit size={16} color="var(--color-text-link)" />
            {t('captureModal.editItems')}
          </button>
        </div>
        <div className="shrink-0">
          <DishList dishes={result.dishes} onPressDish={onEdit} />
        </div>

        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-sunken">
          <div className="flex-1">
            <div className="text-base font-semibold text-primary">{t('captureModal.correctionCardTitle')}</div>
            <div className="text-xs leading-[18px] text-secondary">{t('captureModal.correctionCardBody')}</div>
          </div>
          <button type="button" onClick={onCorrect} className="min-h-11 px-4 rounded-md bg-surface shadow-hairline-strong text-sm font-semibold text-primary cursor-pointer">
            {t('captureModal.correctionCardCta')}
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-secondary">
          <IconInfo size={14} color="var(--color-text-secondary)" />
          {t('captureModal.disclaimerShort')}
        </div>
      </div>

      <div className="border-t border-border px-4 pt-3 flex flex-col gap-2.5" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
        {flagged && <FlaggedPhotoCard source={flagged} reason={result.imageSourceReason} />}
        <div className="flex gap-2.5">
          {canRetake && <Button variant="outline" onClick={onRetake}>{t('captureModal.retake')}</Button>}
          <Button onClick={onDone}>{t('captureModal.done')}</Button>
        </div>
      </div>
    </>
  )
}
