'use client'

import { useTranslation } from '@/lib/i18n/LanguageContext'
import ExpandableText from '@/components/meal/ExpandableText'
import { IconAlertCircle } from '@/components/ui/icons'

const RETAKEABLE = ['screenshot', 'screen_photo', 'printed_image'] as const
export type RetakeableSource = (typeof RETAKEABLE)[number]

export function flaggedSource(source?: string): RetakeableSource | null {
  return (RETAKEABLE as readonly string[]).includes(source ?? '') ? (source as RetakeableSource) : null
}

/** Peringatan bahwa foto tampaknya bukan foto makanan langsung. `reason` (teks AI) hanya ada dalam bahasa Indonesia. */
export default function FlaggedPhotoCard({ source, reason }: { source: RetakeableSource; reason?: string }) {
  const { t, language } = useTranslation()
  const detail = [
    t(`captureModal.flagged.${source}`),
    reason && language === 'id' ? t('captureModal.flaggedReason', { reason: reason.replace(/[.\s]+$/, '') }) : t('captureModal.flaggedReplace'),
  ].join(' ')
  return (
    <div className="flex gap-2.5 rounded-xl px-3.5 py-2.5 bg-warning-tint border border-warning-border">
      <IconAlertCircle size={18} color="var(--color-warning-text)" className="shrink-0 mt-1" />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-primary">{t('captureModal.flaggedTitle')}</div>
        <ExpandableText text={detail} lines={2} label={t('captureModal.more')} className="text-xs leading-5 text-secondary" />
      </div>
    </div>
  )
}
