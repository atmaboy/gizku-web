type Macros = { protein: number; carbs: number; fat: number }

/** Asal kalori: protein dan karbo 4 kkal/g, lemak 9 kkal/g. */
export default function MacroBar({ total, onDark = false }: { total: Macros; onDark?: boolean }) {
  const parts = [
    { key: 'protein', kcal: Math.max(0, Number(total.protein) || 0) * 4 },
    { key: 'carbs', kcal: Math.max(0, Number(total.carbs) || 0) * 4 },
    { key: 'fat', kcal: Math.max(0, Number(total.fat) || 0) * 9 },
  ].filter(p => p.kcal > 0)
  return (
    <div className="flex h-2 gap-0.5 rounded-pill overflow-hidden" style={{ background: parts.length ? undefined : 'var(--color-bg-inverse-raised)' }} aria-hidden>
      {parts.map(p => (
        <div key={p.key} style={{ flexGrow: p.kcal, flexBasis: 0, background: `var(--color-${p.key}${onDark ? '-on-dark' : ''})` }} />
      ))}
    </div>
  )
}
