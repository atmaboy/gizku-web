'use client'
/**
 * Piring interaktif + bagian halaman yang mengikuti isinya (catatan harian,
 * sisa kalori). Isi piring disimpan di `PlateProvider`; semua yang lain di
 * landing tetap komponen server.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ViewContent } from '@/lib/landing/render'
import type { Lang } from '@/lib/landing/text'
import { fill, fmt, UI } from '@/lib/landing/ui'
import AuthAwareLink from '../AuthAwareLink'
import type { CtaButton } from './cta'
import { Sticker } from './Sticker'
import { GizkuMark, SCALLOP } from './shapes'

type Hero = ViewContent['hero']
type Food = Hero['foods'][number]
type Last = { kind: 'removed'; name: string } | null

/* Kemiringan stiker (derajat) selama belum di piring. */
const TILT = [-9, 8, 10, 10, -7, 8, -12, 12, 9, -8]
const RING = 2 * Math.PI * 232
const isPhone = () => window.matchMedia('(max-width: 899px)').matches

function usePlateState(hero: Hero) {
  const [on, setOn] = useState<string[]>(() => hero.foods.filter(f => f.initial).map(f => f.id).slice(0, hero.maxItems))
  const [wiggle, setWiggle] = useState<string | null>(null)
  const [invite, setInvite] = useState(false)
  const [touched, setTouched] = useState(false)
  /** Pengunjung sendiri sudah mengubah isi piring (contoh pembuka tidak dihitung). */
  const [changed, setChanged] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [last, setLast] = useState<Last>(null)
  const timers = useRef<number[]>([])
  const think = useRef(0)

  const stopDemo = useCallback(() => {
    timers.current.forEach(t => { window.clearTimeout(t); window.clearInterval(t) })
    timers.current = []
    setWiggle(null)
    setInvite(false)
  }, [])

  const change = useCallback((next: (cur: string[]) => string[], removed: Last = null) => {
    setLast(removed)
    setOn(next)
    setThinking(true)
    window.clearTimeout(think.current)
    think.current = window.setTimeout(() => setThinking(false), 700)
  }, [])

  // Contoh pembuka: dua makanan masuk sendiri, lalu stiker bergoyang bergantian.
  useEffect(() => {
    const spare = hero.foods.filter(f => !f.initial)
    const demo = [spare[2], spare[7]].filter((f): f is Food => !!f)
    const add = (id: string) => (cur: string[]) => cur.includes(id) ? cur : [...cur, id].slice(-hero.maxItems)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOn(cur => demo.reduce((acc, f) => add(f.id)(acc), cur))
      return
    }
    const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms))
    demo.forEach((f, i) => {
      later(800 + i * 2100, () => setWiggle(f.id))
      later(1500 + i * 2100, () => { setWiggle(null); change(add(f.id)) })
    })
    later(5600, () => {
      let n = 0
      const step = () => {
        const f = spare[(n++ * 3 + 1) % Math.max(1, spare.length)]
        setInvite(true)
        setWiggle(f?.id ?? null)
        later(750, () => setWiggle(null))
      }
      step()
      timers.current.push(window.setInterval(step, 1900))
    })
    return () => { stopDemo(); window.clearTimeout(think.current) }
  }, [hero.foods, hero.maxItems, change, stopDemo])

  const touch = useCallback(() => { setTouched(true); stopDemo() }, [stopDemo])

  const actions = useMemo(() => ({
    put(id: string) {
      touch()
      setChanged(true)
      change(cur => cur.includes(id) ? cur : [...(cur.length >= hero.maxItems ? cur.slice(1) : cur), id])
    },
    take(id: string) {
      touch()
      setChanged(true)
      change(cur => cur.filter(x => x !== id), { kind: 'removed', name: hero.foods.find(f => f.id === id)?.name ?? '' })
    },
    shuffle() {
      touch()
      setChanged(true)
      change(() => [...hero.foods].sort(() => Math.random() - .5).slice(0, Math.min(5, hero.maxItems)).map(f => f.id))
    },
    clear() { touch(); setChanged(true); change(() => []) },
    touch,
  }), [hero.foods, hero.maxItems, change, touch])

  const items = on.map(id => hero.foods.find(f => f.id === id)).filter((f): f is Food => !!f)
  const sum = (k: 'kcal' | 'p' | 'c' | 'f') => items.reduce((a, f) => a + f[k], 0)
  const total = { kcal: sum('kcal'), p: sum('p'), c: sum('c'), f: sum('f') }

  return { hero, on: items.map(f => f.id), items, total, left: hero.dailyTarget - total.kcal, wiggle, invite, touched, changed, thinking, last, ...actions }
}

type PlateState = ReturnType<typeof usePlateState> & { lang: Lang }
const PlateContext = createContext<PlateState | null>(null)

function usePlate() {
  const v = useContext(PlateContext)
  if (!v) throw new Error('PlateProvider tidak ada')
  return v
}

export function PlateProvider({ hero, lang, children }: { hero: Hero; lang: Lang; children: React.ReactNode }) {
  const state = usePlateState(hero)
  return <PlateContext.Provider value={{ ...state, lang }}>{children}</PlateContext.Provider>
}

/* ─── Panggung hero ─── */

function bubbleText(s: PlateState, phone: boolean): string {
  const b = s.hero.bubbles
  const n = (v: number) => fmt(v, s.lang)
  if (s.invite) return phone ? b.inviteMobile : b.inviteDesktop
  if (!s.items.length) return b.empty
  if (s.left < 0) return fill(b.overTarget, { lewat: n(-s.left) })
  if (s.left <= 250) return fill(b.nearTarget, { sisa: n(s.left) })
  if (s.last) return fill(b.removed, { nama: s.last.name.toLowerCase(), sisa: n(s.left) })
  const f = s.items[s.items.length - 1]
  return fill(b.added, { nama: f.name, kkal: n(f.kcal), sisa: n(s.left) })
}

function Arc({ color, length, offset }: { color: string; length: number; offset: number }) {
  return <circle className="lp-arc" cx="260" cy="260" r="232" stroke={color} strokeDasharray={`${length.toFixed(1)} 1458`} strokeDashoffset={(-offset).toFixed(1)} />
}

export function PlateStage({ cta, children }: { cta: CtaButton; children: React.ReactNode }) {
  const s = usePlate()
  const t = UI[s.lang]
  const plate = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const start = useRef<{ id: string; x: number; y: number } | null>(null)
  const dragged = useRef(false)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)

  function onDown(id: string, e: React.PointerEvent<HTMLButtonElement>) {
    s.touch()
    dragged.current = false
    if (e.button || isPhone()) return
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { id, x: e.clientX, y: e.clientY }
  }
  function onMove(e: React.PointerEvent) {
    const d = start.current
    if (!d || !stage.current) return
    if (!dragged.current && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return
    dragged.current = true
    const r = stage.current.getBoundingClientRect()
    setDrag({ id: d.id, x: e.clientX - r.left, y: e.clientY - r.top })
  }
  function onUp(e: React.PointerEvent) {
    const d = start.current
    start.current = null
    if (!d || !dragged.current || !plate.current) return setDrag(null)
    const r = plate.current.getBoundingClientRect()
    const inside = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width / 2 + 30
    if (inside) s.put(d.id)
    else if (s.on.includes(d.id)) s.take(d.id)
    setDrag(null)
  }
  function onClick(id: string) {
    s.touch()
    if (dragged.current) { dragged.current = false; return }
    if (s.on.includes(id)) s.take(id)
    else s.put(id)
  }

  const t4 = Math.max(1, s.total.p * 4 + s.total.c * 4 + s.total.f * 9)
  const share = Math.min(1, s.total.kcal / s.hero.dailyTarget) * RING
  const afterTry = s.changed && s.items.length > 0 && !!cta.label.trim()
  const arc = [s.total.p * 4, s.total.c * 4, s.total.f * 9].map(v => v / t4 * share)

  return (
    <div ref={stage} className="lp-stage">
      <svg aria-hidden viewBox="0 0 640 640" className="lp-mat">
        <path d={SCALLOP} fill="#ffe45c" />
        <circle cx="320" cy="320" r="284" fill="none" stroke="#1b1f1b" strokeOpacity=".28" strokeWidth="2.5" strokeDasharray="7 9" strokeLinecap="round" />
      </svg>

      {children}

      <div ref={plate} className="lp-plate">
        <svg viewBox="0 0 520 520" aria-hidden>
          <circle cx="260" cy="260" r="205" fill="none" stroke="#eef0ec" strokeWidth="3" />
          <g transform="rotate(-90 260 260)" fill="none" strokeWidth="26">
            <circle cx="260" cy="260" r="232" stroke="#eef0ec" />
            <Arc color="#e8622a" length={arc[0]} offset={0} />
            <Arc color="#f0b01e" length={arc[1]} offset={arc[0]} />
            <Arc color="#2474d6" length={arc[2]} offset={arc[0] + arc[1]} />
          </g>
        </svg>
        <div className="lp-plate-text">
          {s.items.length ? (
            <>
              <span className="lp-u lp-total">{fmt(s.total.kcal, s.lang)}</span>
              <span className="lp-left">{s.left >= 0 ? t.left(fmt(s.left, s.lang)) : t.over(fmt(-s.left, s.lang))}</span>
            </>
          ) : <span className="lp-u lp-put">{t.putHere}</span>}
        </div>
      </div>

      <div role="group" aria-label={t.plate}>
        {s.hero.foods.map((f, i) => {
          const n = s.on.indexOf(f.id)
          const angle = (n * 360 / Math.max(1, s.on.length) - 90) * Math.PI / 180
          // Di desktop, yang belum di piring berjajar satu baris dengan jarak sama rata.
          const off = s.hero.foods.filter(x => !s.on.includes(x.id))
          const k = off.findIndex(x => x.id === f.id) - (off.length - 1) / 2
          const pulled = drag?.id === f.id
          return (
            <button
              key={f.id}
              type="button"
              className="lp-food"
              aria-pressed={n >= 0}
              aria-label={`${f.name}, ${fmt(f.kcal, s.lang)} ${t.kcal}`}
              data-drag={pulled || undefined}
              onPointerDown={e => onDown(f.id, e)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onClick={() => onClick(f.id)}
              style={{
                '--k': k, '--n': Math.max(1, off.length), '--hr': `${TILT[i % TILT.length]}deg`,
                '--col': i % 5 + .5, '--my': i < 5 ? '732px' : '818px',
                '--ux': (Math.cos(angle) * .295).toFixed(4), '--uy': (Math.sin(angle) * .295).toFixed(4),
                '--pr': `${(i * 37) % 24 - 12}deg`,
                ...(pulled ? { '--gx': `${drag.x}px`, '--gy': `${drag.y}px` } : {}),
              } as React.CSSProperties}
            >
              <span className="lp-turn">
                <span className={s.wiggle === f.id ? 'lp-wiggle' : undefined}>
                  <Sticker name={f.sticker} />
                </span>
              </span>
              <span className="lp-lab"><span className="lp-lab-name">{f.name} </span>{fmt(f.kcal, s.lang)}<span className="lp-lab-unit"> {t.kcal}</span></span>
            </button>
          )
        })}
      </div>

      <div className="lp-side lp-s2" data-try={afterTry || undefined}>
        <div className="lp-say">
          <span className="lp-face">
            {s.thinking ? <span className="lp-spin" aria-hidden /> : <GizkuMark size={44} round />}
          </span>
          <p aria-live={s.touched ? 'polite' : 'off'}>
            {s.thinking ? s.hero.labels.thinking : (
              <>
                <span className="lp-desk">{bubbleText(s, false)}</span>
                <span className="lp-phone">{bubbleText(s, true)}</span>
              </>
            )}
          </p>
        </div>
        <div className="lp-mak">
          {([['#e8622a', t.protein, s.total.p], ['#f0b01e', t.carbs, s.total.c], ['#2474d6', t.fat, s.total.f]] as const).map(([color, label, v]) => (
            <span key={label}><i style={{ background: color }} />{label} {fmt(v, s.lang)} g</span>
          ))}
        </div>
        {afterTry && (
          <div className="lp-try">
            <p>{s.hero.afterTry}</p>
            <AuthAwareLink guestHref={cta.guestHref} authHref={cta.authHref} className="lp-btn lp-try-btn">{cta.label}</AuthAwareLink>
          </div>
        )}
      </div>

      <div className="lp-ctl">
        <button type="button" onClick={s.shuffle} className="lp-ctl-a">{s.hero.labels.shuffle}</button>
        <button type="button" onClick={s.clear} className="lp-ctl-b">{s.hero.labels.clear}</button>
      </div>
    </div>
  )
}

/* ─── Kartu "Hari ini" + batang makro ─── */

export function Receipt() {
  const s = usePlate()
  const t = UI[s.lang]
  return (
    <div className="lp-receipt">
      <div className="lp-receipt-head"><span className="lp-u">{t.today}</span><span>{t.foods(s.items.length)}</span></div>
      <ul>
        {s.items.map(f => (
          <li key={f.id}>
            <Sticker name={f.sticker} size={40} outline={false} />
            <span>{f.name}</span>
            <b>{fmt(f.kcal, s.lang)} {t.kcal}</b>
          </li>
        ))}
      </ul>
      {s.items.length === 0 && <p>{t.emptyLog} <a href="#top">{t.fillAbove}</a></p>}
      <div className="lp-receipt-total">
        <span>{t.total}</span>
        <span className="lp-u">{fmt(s.total.kcal, s.lang)} <small>{t.kcal}</small></span>
      </div>
    </div>
  )
}

export function MacroBars() {
  const s = usePlate()
  const t = UI[s.lang]
  const cap = Math.max(60, s.total.p, s.total.c, s.total.f)
  return (
    <div className="lp-bars">
      {([['#e8622a', t.protein, s.total.p], ['#f0b01e', t.carbs, s.total.c], ['#2474d6', t.fat, s.total.f]] as const).map(([color, label, v]) => (
        <div key={label}>
          <div className="lp-bar-label"><span>{label}</span><span>{fmt(v, s.lang)} g</span></div>
          <div className="lp-bar"><div style={{ width: `${(v / cap * 100).toFixed(1)}%`, background: color }} /></div>
        </div>
      ))}
    </div>
  )
}

export function Remaining() {
  const s = usePlate()
  const t = UI[s.lang]
  const target = fmt(s.hero.dailyTarget, s.lang)
  return (
    <div aria-hidden>
      <div className="lp-rem">
        <span className="lp-u">{fmt(Math.abs(s.left), s.lang)}</span>
        <span>{s.left >= 0 ? t.leftOf(target) : t.overOf(target)}</span>
      </div>
      <div className="lp-bar lp-rem-bar"><div style={{ width: `${Math.min(100, s.total.kcal / s.hero.dailyTarget * 100).toFixed(1)}%`, background: '#147a3d' }} /></div>
    </div>
  )
}
