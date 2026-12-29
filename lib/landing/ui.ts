/** Teks tetap landing (bukan isi CMS), per bahasa. */
import type { Lang } from './text'

export const UI = {
  id: {
    locale: 'id-ID', kcal: 'kkal', protein: 'Protein', carbs: 'Karbo', fat: 'Lemak',
    today: 'Hari ini', foods: (n: number) => `${n} makanan`, total: 'Total',
    emptyLog: 'Piringmu masih kosong.', fillAbove: 'Isi dulu di atas',
    putHere: 'Taruh makananmu di sini',
    left: (n: string) => `sisa ${n} kkal`, over: (n: string) => `lewat ${n} kkal`,
    leftOf: (t: string) => `kkal lagi dari ${t}`, overOf: (t: string) => `kkal lewat dari ${t}`,
    downloadOn: 'Download di', soonOn: 'Segera di', sendVia: 'Kirim foto via', soon: 'segera hadir',
    downloadShort: 'Unduh di', soonShort: 'Segera di', sendShort: 'Chat di',
    shotAlt: 'Layar Hasil analisa di app Gizku: nasi goreng udang dan telur, 470 kkal, protein 22 g, karbo 58 g, lemak 17 g',
    shotAltCustom: 'Layar Hasil analisa di app Gizku: kalori, protein, karbo, dan lemak',
    plate: 'Isi piring contoh', switchTo: 'EN', switchLabel: 'Read in English',
    nav: 'Navigasi utama', legal: 'Dokumen', home: 'Beranda', badges: 'Unduh aplikasi',
  },
  en: {
    locale: 'en-US', kcal: 'kcal', protein: 'Protein', carbs: 'Carbs', fat: 'Fat',
    today: 'Today', foods: (n: number) => (n === 1 ? '1 food' : `${n} foods`), total: 'Total',
    emptyLog: 'Your plate is still empty.', fillAbove: 'Fill it up first',
    putHere: 'Put your food here',
    left: (n: string) => `${n} kcal left`, over: (n: string) => `${n} kcal over`,
    leftOf: (t: string) => `kcal left of ${t}`, overOf: (t: string) => `kcal over ${t}`,
    downloadOn: 'Get it on', soonOn: 'Coming soon to', sendVia: 'Send photos via', soon: 'coming soon',
    downloadShort: 'Get it on', soonShort: 'Soon on', sendShort: 'Chat on',
    shotAlt: 'Gizku app result screen: shrimp and egg fried rice, 470 kcal, protein 22 g, carbs 58 g, fat 17 g',
    shotAltCustom: 'Gizku app result screen: calories, protein, carbs and fat',
    plate: 'Sample plate', switchTo: 'ID', switchLabel: 'Baca dalam Bahasa Indonesia',
    nav: 'Main navigation', legal: 'Documents', home: 'Home', badges: 'Get the app',
  },
} satisfies Record<Lang, unknown>

export const fmt = (n: number, lang: Lang) => Math.round(n).toLocaleString(UI[lang].locale)
export const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m)
