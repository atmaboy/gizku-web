'use client'

import { useId, useState } from 'react'
import Button from '@/components/ui/Button'
import { useModal } from '@/components/ui/useModal'
import { IconInfo } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

/** Lembar "Koreksi dengan AI": foto yang sama dianalisa ulang dengan tulisan user. */
export default function CorrectionSheet({ busy, onClose, onOpenEditor, onSubmit }: {
  busy: boolean
  onClose: () => void
  onOpenEditor: () => void
  onSubmit: (text: string) => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const titleId = useId()
  const inputId = useId()
  const close = () => { if (!busy) onClose() }
  const ref = useModal<HTMLDivElement>(true, close)

  const chips = (['Bigger', 'Smaller', 'Missing'] as const).map(k => ({
    label: t(`correctionSheet.chip${k}`),
    sentence: t(`correctionSheet.chip${k}Text`),
  }))

  function append(sentence: string) {
    setText(prev => {
      const trimmed = prev.trimEnd()
      if (!trimmed) return sentence
      return `${trimmed}${/[.:!?]$/.test(trimmed) ? ' ' : '. '}${sentence}`
    })
  }

  const [hintBefore, hintAfter] = t('correctionSheet.manualHint', { link: '\u0000' }).split('\u0000')

  return (
    <div className="fixed inset-0 z-[300] flex items-end justify-center bg-scrim" onClick={close}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={e => e.stopPropagation()}
        className="w-full max-w-[480px] max-h-[90dvh] overflow-auto bg-surface rounded-t-2xl px-4 pt-2.5 flex flex-col gap-3.5"
        style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}>
        <div className="w-9 h-1 rounded-pill bg-muted mx-auto" aria-hidden />
        <div>
          <h2 id={titleId} className="text-lg font-semibold text-primary">{t('correctionSheet.title')}</h2>
          <p className="text-sm text-secondary mt-1">{t('correctionSheet.body')}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="text-xs font-medium text-secondary">{t('correctionSheet.label')}</label>
          <textarea id={inputId} value={text} onChange={e => setText(e.target.value)} disabled={busy} rows={4}
            placeholder={t('captureModal.correctPlaceholder')}
            className="w-full box-border rounded-lg bg-surface shadow-hairline-strong border-none px-3.5 py-3 text-base text-primary resize-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600" />
        </div>
        <div className="flex flex-wrap gap-2">
          {chips.map(c => (
            <button key={c.label} type="button" onClick={() => append(c.sentence)} disabled={busy}
              className="min-h-11 px-3 rounded-md bg-sunken shadow-hairline text-sm font-medium text-primary cursor-pointer">
              {c.label}
            </button>
          ))}
        </div>
        <p className="flex gap-2 text-xs text-secondary">
          <IconInfo size={14} color="var(--color-text-secondary)" className="shrink-0 mt-px" />
          <span>
            {hintBefore}
            <button type="button" onClick={onOpenEditor} disabled={busy} className="text-link font-semibold cursor-pointer">{t('captureModal.editItems')}</button>
            {hintAfter}
          </span>
        </p>
        <div className="flex gap-2.5">
          <Button variant="outline" onClick={close} disabled={busy}>{t('common.cancel')}</Button>
          <Button onClick={() => onSubmit(text.trim())} loading={busy} disabled={!text.trim()}>{t('correctionSheet.submit')}</Button>
        </div>
      </div>
    </div>
  )
}
