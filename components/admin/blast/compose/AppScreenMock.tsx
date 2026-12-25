import { NOTIFICATION_SCREENS } from '@/lib/notificationLinks'

/** Isi tiruan per layar app tujuan: cukup untuk mengenali halaman mana yang dibuka. */
const SCREEN_ROWS: Record<string, { title: string; hero?: string; rows: string[] }> = {
  riwayat:        { title: 'Riwayat', hero: 'Total kalori hari ini', rows: ['Makanan 1', 'Makanan 2'] },
  progres:        { title: 'Progres', hero: 'Ring kalori dan makro', rows: ['Grafik mingguan', 'Target harian'] },
  limit:          { title: 'Ajukan kenaikan limit', rows: ['Limit sekarang', 'Alasan', 'Tombol Kirim'] },
  telegram:       { title: 'Telegram', rows: ['Status koneksi', 'Hubungkan bot'] },
  language:       { title: 'Bahasa', rows: ['Indonesia', 'English'] },
  report:         { title: 'Kirim masukan', rows: ['Judul', 'Pesan', 'Lampiran'] },
  premium_status: { title: 'Status Premium', hero: 'Masa berlaku Premium', rows: ['Manfaat'] },
}

export function screenName(key: string) {
  return SCREEN_ROWS[key]?.title ?? NOTIFICATION_SCREENS.find(s => s.key === key)?.label ?? key
}

export default function AppScreenMock({ screen }: { screen: string }) {
  const s = SCREEN_ROWS[screen] ?? { title: screenName(screen), rows: [] }
  return (
    <>
      <p className="text-lg font-bold text-primary">{s.title}</p>
      {s.hero && <div className="mt-2 rounded-md bg-brand text-white text-xs font-semibold px-3 py-5">{s.hero}</div>}
      {s.rows.map(r => <div key={r} className="mt-2 rounded-sm border border-border px-3 py-2.5 text-xs text-ink-900">{r}</div>)}
    </>
  )
}
