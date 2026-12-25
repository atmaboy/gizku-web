'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import ScreenHeader from '@/components/ui/ScreenHeader'
import Card from '@/components/ui/Card'
import { IconHistory, IconCamera, IconCheck } from '@/components/ui/icons'
import { GizkuIcon } from '@/components/GizkuIcon'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import { ledgerRowTitle } from '@/lib/limitFormat'
import type { LedgerTitleKey, LedgerTitleParams } from '@/lib/limitLedger'

type LedgerRowType = 'usage' | 'tier-approved-reset' | 'expiry-reset' | 'daily-reset'
type LedgerRow = {
  date: string
  type: LedgerRowType
  title: string
  titleKey?: LedgerTitleKey
  titleParams?: LedgerTitleParams
  before: number
  after: number
  delta: number
}

/** Ubin ikon per jenis baris: warna latar + ikon. */
const TILE: Record<LedgerRowType, { className: string; icon: React.ReactNode }> = {
  usage: { className: 'bg-[var(--color-bg-info-tint)] text-link', icon: <IconCamera size={18} /> },
  'daily-reset': { className: 'bg-accent text-accent-on', icon: <GizkuIcon name="muat-ulang" size={18} /> },
  'tier-approved-reset': { className: 'bg-success-tint text-success', icon: <IconCheck size={18} /> },
  'expiry-reset': { className: 'bg-muted text-secondary', icon: <GizkuIcon name="jam" size={18} /> },
}

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('nl_token') || ''}` }
}
function fmtDate(dateStr: string, locale: string) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' })
}

export default function LimitLedgerPage() {
  const router = useRouter()
  const { t, language } = useTranslation()
  const locale = language === 'en' ? 'en-US' : 'id-ID'
  const [loading, setLoading] = useState(true)
  const [balance, setBalance] = useState<number | null>(null)
  const [rows, setRows] = useState<LedgerRow[]>([])
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [total, setTotal] = useState(0)

  const [dailyLimit, setDailyLimit] = useState(0)

  function loadLedger(p: number) {
    setLoading(true)
    fetch(`/api/limit?action=ledger&page=${p}&pageSize=10`, { headers: authHeaders(), cache: 'no-store' })
      .then(res => {
        if (res.status === 401) { router.replace('/login'); return null }
        return res.json()
      })
      .then(data => {
        if (!data) return
        setBalance(data.balance ?? 0)
        setRows(Array.isArray(data.rows) ? data.rows : [])
        setPage(data.page ?? p)
        setPageCount(data.pageCount ?? 1)
        setTotal(data.total ?? 0)
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadLedger(1)
    fetch('/api/limit?action=summary', { headers: authHeaders(), cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (data) setDailyLimit(data.dailyLimit ?? 0) })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <ScreenHeader title={t('limitHistory.title')} onBack={() => router.back()} />

      <div className="flex-1 overflow-auto px-4 pt-4 pb-10">
        <div className="rounded-xl bg-brand text-white p-4 mb-3">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-medium">{t('limitHistory.currentBalance')}</div>
            {balance === null ? (
              <div className="gizku-skeleton h-8 w-20" />
            ) : (
              <div className="text-3xl font-bold tabular-nums">
                {balance}{dailyLimit > 0 && <span className="text-base font-semibold"> / {dailyLimit}</span>}
              </div>
            )}
          </div>
          {balance !== null && dailyLimit > 0 && (
            <div className="flex gap-1 mt-3" aria-hidden>
              {Array.from({ length: Math.min(dailyLimit, 20) }, (_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i < Math.round((balance / dailyLimit) * Math.min(dailyLimit, 20)) ? 'bg-accent' : 'bg-black/20'}`} />
              ))}
            </div>
          )}
        </div>

        {loading && (
          <div className="flex flex-col gap-2.5">
            {[1, 2, 3, 4].map(i => <div key={i} className="gizku-skeleton h-16" />)}
          </div>
        )}

        {!loading && rows.length === 0 && (
          <div className="flex flex-col items-center text-center py-16 px-6 gap-2">
            <IconHistory size={40} color="var(--color-text-tertiary)" strokeWidth={1.5} />
            <div className="text-lg font-semibold text-primary">{t('limitHistory.emptyTitle')}</div>
            <div className="text-sm text-secondary leading-normal max-w-[260px]">
              {t('limitHistory.emptyBody')}
            </div>
          </div>
        )}

        {!loading && rows.length > 0 && (
          <>
            <Card className="overflow-hidden">
              {rows.map((row, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 px-3.5 py-3"
                  style={{ borderBottom: i < rows.length - 1 ? '1px solid var(--color-border-default)' : 'none' }}
                >
                  <span className={`size-10 rounded-[10px] grid place-items-center shrink-0 ${TILE[row.type].className}`} aria-hidden>{TILE[row.type].icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-base font-medium text-primary truncate">{ledgerRowTitle(row, t)}</div>
                    <div className="text-xs text-secondary mt-0.5">
                      {t(row.type === 'usage' || row.type === 'daily-reset' ? 'limitHistory.rowLeft' : 'limitHistory.rowPerDay', { date: fmtDate(row.date, locale), n: row.after })}
                    </div>
                  </div>
                  <div className="text-base font-bold text-primary tabular-nums whitespace-nowrap shrink-0">
                    {row.delta >= 0 ? `+${row.delta}` : row.delta}
                  </div>
                </div>
              ))}
            </Card>

            {pageCount > 1 && (
              <div className="flex items-center justify-between gap-3 mt-3">
                <span className="text-xs text-secondary tabular-nums">{t('limitHistory.pageInfo', { page, pageCount, total })}</span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => loadLedger(page - 1)}
                    className="min-h-[44px] px-3 text-xs font-semibold rounded-lg text-primary shadow-hairline-strong transition disabled:opacity-40"
                  >
                    {t('limitHistory.prevPage')}
                  </button>
                  <button
                    disabled={page >= pageCount}
                    onClick={() => loadLedger(page + 1)}
                    className="min-h-[44px] px-3 text-xs font-semibold rounded-lg text-primary shadow-hairline-strong transition disabled:opacity-40"
                  >
                    {t('limitHistory.nextPage')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
