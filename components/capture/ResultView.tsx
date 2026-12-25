'use client'

import Button from '@/components/ui/Button'
import { IconEdit, IconInfo } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import { pickLocalizedText } from '@/lib/i18n/localizedAnalysis'
import CorrectionPanel from './CorrectionPanel'
import EditMenuForm from './EditMenuForm'
import type { AnalysisResult } from './types'

type Props = {
  result: AnalysisResult
  imageDataUrl: string
  autoSaving: boolean
  editResult: AnalysisResult | null
  patchingManual: boolean
  showKoreksi: boolean
  koreksiText: string
  reanalyzing: boolean
  onEditChange: (next: AnalysisResult) => void
  onEditCancel: () => void
  onEditApply: () => void
  onShowKoreksi: (v: boolean) => void
  onKoreksiText: (v: string) => void
  onReanalyze: () => void
  onManualEdit: () => void
  onClose: () => void
}

export default function ResultView({
  result, imageDataUrl, autoSaving, editResult, patchingManual, showKoreksi, koreksiText, reanalyzing,
  onEditChange, onEditCancel, onEditApply, onShowKoreksi, onKoreksiText, onReanalyze, onManualEdit, onClose,
}: Props) {
  const { t, language } = useTranslation()
  const showFullEdit = !!editResult

function healthScoreInfo(score: number) {
  const color = score >= 8 ? 'var(--color-success)' : score >= 6 ? 'var(--color-warning)' : 'var(--color-danger)'
  const label = score >= 8 ? t('captureModal.healthGood') : score >= 6 ? t('captureModal.healthOk') : t('captureModal.healthPoor')
  return { color, label }
}

const macroBadge = (label: string, value: string, color: string) => (
  <div key={label} className="flex flex-col items-center gap-1 flex-1">
    <span className="text-xl font-semibold" style={{ color }}>{value}</span>
    <span className="text-2xs text-secondary uppercase tracking-[0.4px]">{label}</span>
  </div>
)

  const localizedAssessment = pickLocalizedText(result.assessment, result.assessmentEn, language)

  return (
    <>
      {imageDataUrl && (
        <div className="relative rounded-2xl overflow-hidden mb-[18px]" style={{ maxHeight: 220 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageDataUrl} alt="" className="w-full block object-cover" style={{ maxHeight: 220 }} />
          <div
            className="absolute bottom-2.5 right-2.5 rounded-md px-2.5 py-1 text-xs font-semibold"
            style={{
              background: autoSaving ? 'rgba(36,30,25,.6)' : 'var(--color-bg-brand-tint)',
              color: autoSaving ? '#fff' : 'var(--color-text-brand)',
            }}
          >
            {autoSaving ? t('captureModal.savingBadge') : t('captureModal.savedBadge')}
          </div>
        </div>
      )}

      {editResult && (
        <EditMenuForm editResult={editResult} saving={patchingManual} onChange={onEditChange} onCancel={onEditCancel} onApply={onEditApply} />
      )}

      {!showFullEdit && (
        <>
          <div className="bg-surface shadow-hairline rounded-lg px-4 py-3.5 mb-4">
            <div className="text-2xs font-semibold text-secondary uppercase tracking-[0.5px] mb-3.5">{t('captureModal.totalNutrition')}</div>
            <div className="flex justify-between gap-2 mb-3.5">
              {macroBadge(t('captureModal.kcal'), String(result.total.calories), 'var(--color-kcal)')}
              {macroBadge(t('captureModal.protein'), `${result.total.protein.toFixed(1)}g`, 'var(--color-protein)')}
              {macroBadge(t('captureModal.carbs'), `${result.total.carbs.toFixed(1)}g`, 'var(--color-carbs)')}
              {macroBadge(t('captureModal.fat'), `${result.total.fat.toFixed(1)}g`, 'var(--color-fat)')}
            </div>
            {!!result.healthScore && (
              <div className="flex items-center gap-2 bg-muted rounded-sm px-3 py-2 mb-2.5">
                <div className="w-2 h-2 rounded-full shrink-0" style={{ background: healthScoreInfo(result.healthScore).color }} />
                <span className="text-xs font-semibold" style={{ color: healthScoreInfo(result.healthScore).color }}>
                  {t('captureModal.healthScore', { score: result.healthScore })}
                </span>
                <span className="text-xs text-secondary">· {healthScoreInfo(result.healthScore).label}</span>
              </div>
            )}
            {localizedAssessment && <div className="text-sm text-secondary leading-normal">{localizedAssessment}</div>}
          </div>

          <div className="text-2xs font-semibold text-secondary uppercase tracking-[0.5px] mb-2.5">
            {t('captureModal.detectedMenuCount', { count: result.dishes.length })}
          </div>
          {result.dishes.map((dish, i) => (
            <div key={i} className="bg-surface shadow-hairline rounded-lg px-3.5 py-3 mb-2">
              <div className="flex justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-base font-medium text-primary">{dish.name}</div>
                  <div className="text-xs text-secondary mt-0.5">{dish.portion}</div>
                </div>
                <div className="text-base font-semibold whitespace-nowrap" style={{ color: 'var(--color-kcal)' }}>{dish.calories} {t('captureModal.kkalSuffix')}</div>
              </div>
              <div className="flex gap-3.5 mt-2">
                <span className="text-xs" style={{ color: 'var(--color-protein)' }}>{t('common.proteinAbbr')}: {dish.protein}g</span>
                <span className="text-xs" style={{ color: 'var(--color-carbs)' }}>{t('common.carbsAbbr')}: {dish.carbs}g</span>
                <span className="text-xs" style={{ color: 'var(--color-fat)' }}>{t('common.fatAbbr')}: {dish.fat}g</span>
              </div>
            </div>
          ))}
        </>
      )}

      <div className="flex gap-2.5 bg-muted rounded-md px-3.5 py-3 my-3.5 mb-5">
        <IconInfo size={16} color="var(--color-text-secondary)" className="shrink-0 mt-0.5" />
        <span className="text-xs text-secondary leading-normal">
          <b className="text-primary">{t('captureModal.disclaimerLabel')}</b> {t('captureModal.disclaimerText')}
        </span>
      </div>

      {!showFullEdit && (
        <div className="flex flex-col gap-2.5">
          {!showKoreksi ? (
            <button
              onClick={() => onShowKoreksi(true)}
              className="w-full h-12 rounded-md bg-brand-tint flex items-center justify-center gap-2 cursor-pointer"
            >
              <IconEdit size={16} color="var(--color-text-brand)" />
              <span className="text-sm font-semibold" style={{ color: 'var(--color-text-brand)' }}>{t('captureModal.correctResult')}</span>
            </button>
          ) : (
                <CorrectionPanel
                  text={koreksiText}
                  busy={reanalyzing}
                  onTextChange={onKoreksiText}
                  onReanalyze={onReanalyze}
                  onManualEdit={onManualEdit}
                  onCancel={() => { onShowKoreksi(false); onKoreksiText('') }}
                />
          )}

          <Button variant="outline" onClick={onClose}>{t('captureModal.anotherPhoto')}</Button>
        </div>
      )}
    </>
  )
}
