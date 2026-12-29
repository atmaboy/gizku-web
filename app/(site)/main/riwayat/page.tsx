'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import MainHeader from '@/components/ui/MainHeader'
import Button from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { IconCalendar, IconChevronDown, IconMeal } from '@/components/ui/icons'
import { useCapture, MEAL_SAVED_EVENT } from '@/components/capture/CaptureContext'
import DaySummaryCard from '@/components/riwayat/DaySummaryCard'
import { DayGroup, MealList, Pager } from '@/components/riwayat/MealList'
import type { DayHistory, DaysHistory, Meal } from '@/components/riwayat/types'
import { fmtDateHeading, fmtDateShort, isoDate, localeFor } from '@/components/meal/format'
import { useTranslation } from '@/lib/i18n/LanguageContext'

const LAST_N_DAYS = 10
const todayStr = () => isoDate(new Date())

export default function RiwayatPage() {
  const router = useRouter()
  const { t, language } = useTranslation()
  const locale = localeFor(language)
  const { openCaptureMenu } = useCapture()

  // `date` null = tampilan 10 hari terakhir.
  const [filter, setFilter] = useState<{ date: string | null; page: number }>(() => ({ date: todayStr(), page: 1 }))
  const [day, setDay] = useState<DayHistory | null>(null)
  const [range, setRange] = useState<DaysHistory | null>(null)
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const dateInputRef = useRef<HTMLInputElement>(null)
  const requestRef = useRef(0)

  const load = useCallback(async (date: string | null, page: number, silent = false) => {
    const request = ++requestRef.current
    if (!silent) setLoading(true)
    try {
      const query = date ? `action=day&date=${date}` : `action=days&days=${LAST_N_DAYS}&page=${page}`
      const res = await fetch(`/api/history?${query}`, { headers: { Authorization: `Bearer ${localStorage.getItem('nl_token') || ''}` } })
      if (res.status === 401) { router.replace('/login'); return }
      if (!res.ok) throw new Error('load failed')
      const data = await res.json()
      if (request !== requestRef.current) return
      if (date) {
        setDay(data as DayHistory)
        setRange(null)
      } else {
        const days = data as DaysHistory
        // Halaman terakhir bisa hilang setelah catatan dihapus.
        if (days.totalPages > 0 && page > days.totalPages) { setFilter({ date: null, page: days.totalPages }); return }
        setRange(days)
        setDay(null)
      }
    } catch {
      if (request === requestRef.current) toast.error(t('riwayat.errors.loadFailed'))
    } finally {
      if (request === requestRef.current) setLoading(false)
    }
  }, [router, t])

  useEffect(() => { load(filter.date, filter.page) }, [load, filter])

  // Segarkan diam-diam setiap kali makanan disimpan dari layar kamera.
  useEffect(() => {
    const handler = () => load(filter.date, filter.page, true)
    window.addEventListener(MEAL_SAVED_EVENT, handler)
    return () => window.removeEventListener(MEAL_SAVED_EVENT, handler)
  }, [load, filter])

  function openDatePicker() {
    const el = dateInputRef.current
    if (!el) return
    try {
      if (typeof el.showPicker === 'function') { el.showPicker(); return }
    } catch { /* browser menolak showPicker: jatuh ke focus/click */ }
    el.focus()
    el.click()
  }

  function openDetail(meal: Meal) {
    sessionStorage.setItem(`nl_riwayat_detail_${meal.id}`, JSON.stringify(meal))
    router.push(`/main/riwayat/${meal.id}`)
  }

  const today = todayStr()
  const pillLabel = filter.date === null
    ? t('riwayat.last10Days')
    : filter.date === today
      ? t('riwayat.todayLabel', { date: fmtDateShort(today, locale) })
      : fmtDateShort(filter.date, locale)

  const dayTitle = (date: string) => {
    const label = new Date(date + 'T00:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })
    return date === today ? t('riwayat.todayLabel', { date: label.split(', ').slice(1).join(', ') || label }) : label
  }

  const isEmpty = day ? day.meals.length === 0 : range ? range.days.length === 0 : false
  const pastDate = filter.date !== null && filter.date !== today

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <MainHeader />

      <div className="flex-1 overflow-auto px-4 pb-8">
        <h1 className="text-2xl font-semibold text-primary my-2 mb-3.5">{t('riwayat.title')}</h1>

        <div className="flex items-center gap-2.5 mb-4 flex-wrap">
          <div className="relative inline-flex shrink-0">
            <button
              type="button"
              onClick={openDatePicker}
              aria-label={`${t('riwayat.filterDateAriaLabel')}: ${pillLabel}`}
              className="gz-press flex items-center gap-2 h-11 px-3.5 rounded-pill bg-sunken select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <IconCalendar size={16} color="var(--color-text-secondary)" />
              <span className="text-sm font-medium text-primary whitespace-nowrap">{pillLabel}</span>
              <IconChevronDown size={12} color="var(--color-text-secondary)" />
            </button>
            {/* Input tanggal asli tersembunyi; dibuka lewat showPicker() supaya klik di mana pun pada tombol berfungsi. */}
            <input
              ref={dateInputRef}
              type="date"
              value={filter.date ?? today}
              max={today}
              onChange={e => setFilter({ date: e.target.value || today, page: 1 })}
              tabIndex={-1}
              aria-hidden
              className="absolute left-0 bottom-0 w-px h-px opacity-0 pointer-events-none"
            />
          </div>
          {/* "Semua": tampilkan 10 hari terakhir. */}
          <button
            type="button"
            onClick={() => setFilter({ date: null, page: 1 })}
            aria-pressed={filter.date === null}
            className="gz-press h-11 px-4 rounded-pill bg-brand text-onbrand text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {t('riwayat.pillSemua')}
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><PageLoader label={t('riwayat.loading')} /></div>
        ) : isEmpty ? (
          <div className="flex flex-col items-center text-center py-16 px-6 gap-2">
            {pastDate
              ? <IconCalendar size={40} color="var(--color-text-tertiary)" />
              : <IconMeal size={40} color="var(--color-text-tertiary)" />}
            <div className="text-lg font-semibold text-primary">{t(pastDate ? 'riwayat.emptyDateTitle' : 'riwayat.emptyTodayTitle')}</div>
            <div className="text-sm text-secondary leading-normal max-w-[260px]">
              {pastDate
                ? <>{t('riwayat.emptyDateBody')}<br /><b className="text-primary">{fmtDateHeading(filter.date!, locale)}</b></>
                : t('riwayat.emptyTodayBody')}
            </div>
            <div className="mt-2">
              {pastDate
                ? <Button variant="outline" size="md" fullWidth={false} onClick={() => setFilter({ date: today, page: 1 })}>{t('riwayat.backToToday')}</Button>
                : <Button size="md" fullWidth={false} onClick={openCaptureMenu}>{t('riwayat.takePhotoNow')}</Button>}
            </div>
          </div>
        ) : day ? (
          <>
            <DaySummaryCard day={day} />
            <MealList meals={day.meals} onOpen={openDetail} />
          </>
        ) : range ? (
          <>
            {range.days.map(d => (
              <DayGroup
                key={d.date}
                title={dayTitle(d.date)}
                meals={d.meals}
                totalCalories={d.totalCalories}
                collapsed={collapsed.includes(d.date)}
                onToggle={() => setCollapsed(c => (c.includes(d.date) ? c.filter(x => x !== d.date) : [...c, d.date]))}
                onOpen={openDetail}
              />
            ))}
            {range.totalPages > 1 && <Pager page={filter.page} totalPages={range.totalPages} onPage={page => setFilter({ date: null, page })} />}
          </>
        ) : null}

        <div className="text-center text-xs text-tertiary mt-6">{t('common.footer')}</div>
      </div>
    </div>
  )
}
