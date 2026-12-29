'use client'

import { useId, useState, useRef, useLayoutEffect } from 'react'
import Button from '@/components/ui/Button'
import Dialog from '@/components/ui/Dialog'
import { useModal } from '@/components/ui/useModal'
import { IconChevronDown, IconTrash } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import MacroBar from './MacroBar'
import { formatKcal, formatNumber, type Language } from './format'

type Dish = { name: string; portion: string; calories: number; protein: number; carbs: number; fat: number }
type Field = { key: number; name: string; portion: string; calories: string; protein: string; carbs: string; fat: string }

const NUMBERS = ['calories', 'protein', 'carbs', 'fat'] as const

/** "," dan "." sama-sama pemisah desimal; kosong atau tidak valid dihitung 0. */
const parseDecimal = (text: string) => {
  const n = parseFloat(text.replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : 0
}

let keySeq = 0
const toField = (d: Dish, language: Language): Field => {
  const text = (n: number) => (n ? String(n).replace('.', language === 'id' ? ',' : '.') : '')
  return { key: ++keySeq, name: d.name, portion: d.portion, calories: text(d.calories), protein: text(d.protein), carbs: text(d.carbs), fat: text(d.fat) }
}
const toDish = (f: Field): Dish => ({
  name: f.name,
  portion: f.portion,
  calories: parseDecimal(f.calories),
  protein: parseDecimal(f.protein),
  carbs: parseDecimal(f.carbs),
  fat: parseDecimal(f.fat),
})

const inputClass = 'w-full box-border h-[52px] rounded-lg bg-surface shadow-hairline-strong border-none px-3.5 text-base text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600'

/** Kolom teks yang melebar ke bawah supaya teks panjang terbaca utuh. Tetap satu baris teks: Enter diabaikan. */
function GrowingInput({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      className={`${inputClass.replace('h-[52px] ', '')} min-h-[52px] py-3.5 leading-6 resize-none overflow-hidden block`}
      value={value}
      placeholder={placeholder}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
      onChange={e => onChange(e.target.value.replace(/[\r\n]+/g, ' '))}
    />
  )
}

/** Layar penuh "Ubah menu": satu kartu lipat per menu, total baru di bawah. */
export default function MealEditor({ dishes: initial, initialIndex, saving, onCancel, onSave }: {
  dishes: Dish[]
  initialIndex?: number
  saving: boolean
  onCancel: () => void
  onSave: (dishes: Dish[]) => void
}) {
  const { t, language } = useTranslation()
  const lang = language as Language
  const [fields, setFields] = useState<Field[]>(() => initial.map(d => toField(d, lang)))
  const [snapshot] = useState(() => JSON.stringify(fields.map(toDish)))
  const [open, setOpen] = useState<number[]>(() => (initialIndex !== undefined && fields[initialIndex] ? [fields[initialIndex].key] : []))
  const [discard, setDiscard] = useState(false)
  const titleId = useId()

  const dishes = fields.map(toDish)
  const changed = JSON.stringify(dishes) !== snapshot
  const invalid = fields.length === 0 || fields.some(f => f.name.trim() === '')
  const total = dishes.reduce(
    (s, d) => ({ calories: s.calories + d.calories, protein: s.protein + d.protein, carbs: s.carbs + d.carbs, fat: s.fat + d.fat }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  )

  function requestClose() {
    if (saving) return
    if (changed) setDiscard(true)
    else onCancel()
  }
  const ref = useModal<HTMLDivElement>(true, requestClose)

  const patch = (key: number, next: Partial<Field>) => setFields(prev => prev.map(f => (f.key === key ? { ...f, ...next } : f)))
  const toggle = (key: number) => setOpen(prev => (prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]))
  function addDish() {
    const f = toField({ name: '', portion: '', calories: 0, protein: 0, carbs: 0, fat: 0 }, lang)
    setFields(prev => [...prev, f])
    setOpen(prev => [...prev, f.key])
  }

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
      className="fixed inset-0 z-[300] max-w-[480px] mx-auto bg-page flex flex-col">
      <div className="px-4 pb-3 border-b border-border" style={{ paddingTop: 'calc(14px + env(safe-area-inset-top, 0px))' }}>
        <h2 id={titleId} className="text-lg font-semibold text-primary">{t('mealEditor.title')}</h2>
      </div>

      <div className="flex-1 overflow-auto p-4 flex flex-col gap-3">
        <p className="text-sm text-secondary">{t('mealEditor.intro')}</p>
        {fields.map((f, i) => {
          const expanded = open.includes(f.key)
          const d = dishes[i]
          return (
            <div key={f.key} className="rounded-xl shadow-hairline bg-surface">
              <button type="button" onClick={() => toggle(f.key)} aria-expanded={expanded}
                className="w-full flex items-center gap-3 min-h-14 px-3.5 py-2.5 text-left cursor-pointer">
                <span className="flex-1 min-w-0">
                  <span className="block text-base font-semibold text-primary truncate">{f.name.trim() || t('mealEditor.newItem')}</span>
                  <span className="block text-xs text-secondary">
                    {[f.portion.trim(), `${formatKcal(d.calories, lang)} ${t('captureModal.kkalSuffix')}`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <IconChevronDown size={14} color="var(--color-text-secondary)" className={expanded ? 'rotate-180' : ''} />
              </button>

              {expanded && (
                <div className="px-3.5 pb-3.5 flex flex-col gap-3">
                  <label className="block">
                    <span className="block text-xs font-medium text-secondary mb-1">{t('mealEditor.nameLabel')}</span>
                    <GrowingInput value={f.name} placeholder={t('mealEditor.namePlaceholder')} onChange={v => patch(f.key, { name: v })} />
                    {f.name.trim() === '' && <span className="block text-xs mt-1 text-danger-text">{t('mealEditor.nameRequired')}</span>}
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-secondary mb-1">{t('mealEditor.portionLabel')}</span>
                    <GrowingInput value={f.portion} placeholder={t('mealEditor.portionPlaceholder')} onChange={v => patch(f.key, { portion: v })} />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {NUMBERS.map(key => (
                      <label key={key} className="block">
                        <span className="block text-xs font-medium text-secondary mb-1">{t(`mealEditor.${key}Label`)}</span>
                        <input inputMode="decimal" className={inputClass} value={f[key]} placeholder="0"
                          onChange={e => patch(f.key, { [key]: e.target.value.replace(/[^0-9.,]/g, '') })} />
                      </label>
                    ))}
                  </div>
                  {fields.length > 1 && (
                    <button type="button" onClick={() => setFields(prev => prev.filter(x => x.key !== f.key))}
                      aria-label={t('mealEditor.removeA11y', { name: f.name.trim() || t('mealEditor.newItem') })}
                      className="self-start flex items-center gap-1.5 min-h-11 text-sm font-semibold text-danger-text cursor-pointer">
                      <IconTrash size={14} color="var(--color-text-danger)" />
                      {t('mealEditor.remove')}
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
        <button type="button" onClick={addDish}
          className="min-h-12 rounded-xl border border-dashed border-border-strong bg-sunken text-link text-sm font-semibold cursor-pointer">
          + {t('mealEditor.addItem')}
        </button>
      </div>

      <div className="border-t border-border px-4 pt-3 flex flex-col gap-2.5" style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}>
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-secondary">{t('mealEditor.newTotal')}</span>
          <span className="text-2xl font-bold text-primary">
            {formatKcal(total.calories, lang)} <span className="text-xs font-normal text-secondary">{t('captureModal.kkalSuffix')}</span>
          </span>
        </div>
        <MacroBar total={total} />
        <div className="flex justify-between gap-2 text-xs text-secondary">
          {(['protein', 'carbs', 'fat'] as const).map(key => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ background: `var(--color-${key})` }} />
              {t(`captureModal.${key}`)} {formatNumber(total[key], lang)} g
            </span>
          ))}
        </div>
        {invalid && <p className="text-xs text-danger-text">{t('mealEditor.fixBeforeSave')}</p>}
        <div className="flex gap-2.5">
          <Button variant="outline" onClick={requestClose}>{t('common.cancel')}</Button>
          <Button onClick={() => onSave(dishes)} loading={saving} disabled={invalid}>{t('mealEditor.save')}</Button>
        </div>
      </div>

      <Dialog
        open={discard}
        onClose={() => setDiscard(false)}
        title={t('mealEditor.discardTitle')}
        actions={[
          { label: t('mealEditor.discard'), variant: 'danger-outline', onClick: onCancel },
          { label: t('mealEditor.keepEditing'), variant: 'outline', onClick: () => setDiscard(false) },
        ]}
      />
    </div>
  )
}
