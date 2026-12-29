'use client'
import { Input, Select } from '@/components/admin/ui'
import { LIMITS } from '@/lib/landing/publish-rules'
import { BUBBLE_KEYS, STICKER_KEYS, newId, type BubbleKey, type Food, type Hero } from '@/lib/landing/schema'
import { tx } from '@/lib/landing/text'
import { useBuilder, useDraft } from '../BuilderContext'
import { AddButton, BiField, Group, ItemCard, ListHeader, RemoveButton, ToggleCard, useBi, useOpenItem } from '../fields'
import SortableList, { DragHandle } from '../SortableList'

const MAX_FOODS = 10
const BUBBLES: Record<BubbleKey, string> = {
  empty: 'Piring kosong', inviteDesktop: 'Ajakan (desktop)', inviteMobile: 'Ajakan (HP)', added: 'Makanan masuk',
  removed: 'Makanan keluar', nearTarget: 'Hampir target', overTarget: 'Lewat target',
}

export default function HeroForm() {
  const { update } = useBuilder()
  const c = useDraft()
  const x = c.hero
  const bi = useBi()
  const set = (patch: Partial<Hero>) => update('hero', { ...x, ...patch })
  const setFood = (id: string, patch: Partial<Food>) => set({ foods: x.foods.map(f => (f.id === id ? { ...f, ...patch } : f)) })
  const { open, toggle, setOpen } = useOpenItem(null)
  const num = (v: string, max = 5000) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)))

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <BiField label="Judul, baris 1" required value={x.wordLeft} onChange={wordLeft => set({ wordLeft })} max={LIMITS.word} />
        <BiField label="Judul, baris 2" required value={x.wordRight} onChange={wordRight => set({ wordRight })} max={LIMITS.word} />
      </div>
      <p className="-mt-3 text-sm text-secondary">Di HP kedua baris jadi satu: maksimal {LIMITS.headline} huruf digabung, termasuk spasi.</p>
      <BiField label="Kalimat pengantar" multiline rows={2} value={x.tagline} onChange={tagline => set({ tagline })} max={LIMITS.tagline} />

      <BiField label="Ajakan setelah mencoba" required value={x.afterTry} onChange={afterTry => set({ afterTry })} max={LIMITS.afterTry}
        help="Muncul di samping tombol ajakan setelah pengunjung mengubah isi piring." />

      <div className="grid grid-cols-2 gap-4">
        <label className="text-base font-semibold text-primary">Target harian (kkal)
          <Input className="mt-1.5" type="number" min={500} max={10000} value={x.dailyTarget} onChange={e => set({ dailyTarget: Math.min(10000, Math.max(500, Math.round(Number(e.target.value) || 500))) })} />
        </label>
        <label className="text-base font-semibold text-primary">Maks. makanan di piring
          <Input className="mt-1.5" type="number" min={1} max={8} value={x.maxItems} onChange={e => set({ maxItems: Math.max(1, num(e.target.value, 8)) })} />
        </label>
      </div>

      <div className="flex flex-col gap-3">
        <ListHeader
          title="Makanan di piring" count={x.foods.length} max={MAX_FOODS}
          action={<AddButton disabled={x.foods.length >= MAX_FOODS} onClick={() => {
            const f: Food = { id: newId('food'), sticker: 'nasi-kuning', name: tx(''), kcal: 100, p: 0, c: 0, f: 0, initial: false }
            set({ foods: [...x.foods, f] })
            setOpen(f.id)
          }}>Tambah makanan</AddButton>}
        />
        <SortableList
          items={x.foods}
          getId={f => f.id}
          onReorder={foods => set({ foods })}
          className="flex flex-col gap-2.5"
          renderItem={(f, handle) => (
            <ItemCard
              open={open === f.id}
              onToggle={() => toggle(f.id)}
              handle={<DragHandle label={`Urutkan ${f.name.id}`} {...handle} />}
              title={f.name.id || 'Tanpa nama'}
              subtitle={`${f.kcal} kkal${f.initial ? ' · ada di piring saat dibuka' : ''}`}
            >
              <BiField label="Nama makanan" required value={f.name} onChange={name => setFood(f.id, { name })} max={LIMITS.foodName} />
              <label className="text-base font-semibold text-primary">Stiker
                <Select className="mt-1.5" value={f.sticker} onChange={e => setFood(f.id, { sticker: e.target.value as Food['sticker'] })}>
                  {STICKER_KEYS.map(k => <option key={k} value={k}>{k.replace(/-/g, ' ')}</option>)}
                </Select>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {([['kcal', 'Kalori'], ['p', 'Protein (g)'], ['c', 'Karbo (g)'], ['f', 'Lemak (g)']] as const).map(([k, label]) => (
                  <label key={k} className="text-base font-semibold text-primary">{label}
                    <Input className="mt-1.5" type="number" min={0} value={f[k]} onChange={e => setFood(f.id, { [k]: num(e.target.value) })} />
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-2.5 text-base text-primary cursor-pointer min-h-11">
                <input type="checkbox" className="w-4 h-4 accent-[var(--green-700)]" checked={f.initial} onChange={e => setFood(f.id, { initial: e.target.checked })} />
                Sudah ada di piring saat halaman dibuka
              </label>
              <div className="flex justify-end"><RemoveButton label={`Hapus ${f.name.id}`} onClick={() => set({ foods: x.foods.filter(i => i.id !== f.id) })} /></div>
            </ItemCard>
          )}
        />
      </div>

      <Group title="Balon chat">
        <p className="text-sm text-secondary">{'Isian otomatis: {nama}, {kkal}, {sisa}, {lewat}.'}</p>
        {BUBBLE_KEYS.map(k => (
          <BiField key={k} label={BUBBLES[k]} value={x.bubbles[k]} onChange={v => set({ bubbles: { ...x.bubbles, [k]: v } })} max={LIMITS.bubble} />
        ))}
      </Group>

      <Group title="Tombol piring">
        {([['thinking', 'Saat berpikir'], ['shuffle', 'Tombol acak'], ['clear', 'Tombol kosongkan']] as const).map(([k, label]) => (
          <BiField key={k} label={label} value={x.labels[k]} onChange={v => set({ labels: { ...x.labels, [k]: v } })} max={LIMITS.buttonText} />
        ))}
      </Group>

      <ToggleCard
        checked={x.showStoreBadges}
        onChange={showStoreBadges => set({ showStoreBadges })}
        label="Tampilkan badge download"
        description={`Google Play, App Store, Telegram: status dan tautannya di Pengaturan global. Bahasa yang diedit: ${bi.lang === 'en' ? 'English' : 'Indonesia'}.`}
      />
    </div>
  )
}
