/**
 * Konten landing 2.0 (dua bahasa), dari paket desain `salinan/landing.json`.
 *
 * Dipakai (1) untuk mengisi draf lewat tombol "Muat konten 2.0", (2) sebagai
 * pengisi bagian yang belum ada saat dokumen lama di-upgrade, dan (3) sebagai
 * tampilan cadangan kalau database tidak bisa dihubungi.
 */
// Hanya impor tipe dari schema: schema → upgrade → file ini (hindari siklus).
import { DEFAULT_AFTER_TRY, DEFAULT_SCREEN_IMAGE } from './fallbacks'
import type { Food, HowCard, LandingContent, StickerKey } from './schema'
import { tx } from './text'

export const DEFAULT_SUPPORT_EMAIL = 'support@gizku.com'

const food = (sticker: StickerKey, id: string, en: string, kcal: number, p: number, c: number, f: number, initial = false): Food =>
  ({ id: sticker, sticker, name: tx(id, en), kcal, p, c, f, initial })

const card = (kind: HowCard['kind'], title: [string, string], description: [string, string], sticker: StickerKey | null = null): HowCard =>
  ({ id: `card_${kind}`, kind, title: tx(...title), description: tx(...description), sticker, screenImage: { ...DEFAULT_SCREEN_IMAGE }, userMessage: tx(''), reply: tx('') })

const faq = (id: string, q: [string, string], a: [string, string], openDefault = false) =>
  ({ id, question: tx(...q), answerHtml: tx(`<p>${a[0]}</p>`, `<p>${a[1]}</p>`), openDefault, status: 'live' as const })

export const DEFAULT_CONTENT: LandingContent = {
  order: ['hero', 'dailyLog', 'howItWorks', 'stats', 'faq', 'cta', 'features', 'testimonials'],
  visibility: {
    hero: true, dailyLog: true, howItWorks: true, stats: true, faq: true, cta: true,
    features: false, testimonials: false,
  },
  settings: {
    ctaUrlGuest: '/login',
    ctaUrlAuth: '/main/riwayat',
    stores: {
      appStore: { status: 'soon', url: '' },
      googlePlay: { status: 'live', url: 'https://play.google.com/store/apps/details?id=com.gizku.app' },
      telegram: { status: 'live', url: 'https://t.me/gizku_bot' },
    },
    seo: {
      title: tx('Gizku, AI nutrition companion. Kenali isi piringmu', 'Gizku, the AI nutrition companion. Know your plate'),
      description: tx(
        'Kenali isi piringmu dari satu foto. Gizku menghitung perkiraan kalori, protein, karbo, dan lemaknya.',
        'Know your plate from one photo. Gizku estimates the calories, protein, carbs and fat.',
      ),
      ogImageUrl: null,
    },
    enPublished: true,
  },
  header: {
    brandName: 'gizku',
    logoUrl: null,
    nav: [
      { id: 'nav_catatan', label: tx('Teman harian', 'Your daily companion'), target: { kind: 'section', section: 'dailyLog' }, active: true },
      { id: 'nav_cara', label: tx('Cara pakai', 'How it works'), target: { kind: 'section', section: 'howItWorks' }, active: true },
      { id: 'nav_faq', label: tx('FAQ', 'FAQ'), target: { kind: 'section', section: 'faq' }, active: true },
      { id: 'nav_masuk', label: tx('Masuk', 'Log in'), target: { kind: 'auto' }, active: true },
    ],
    button: { label: tx('Coba gratis', 'Try it free'), target: { kind: 'auto' } },
    sticky: false,
    showLanguageSwitch: true,
  },
  hero: {
    wordLeft: tx('Kenali isi', 'Know your'),
    wordRight: tx('piringmu', 'plate'),
    tagline: tx(
      'Gizku, AI nutrition companion yang nemenin kamu makan tiap hari.',
      'Gizku, the AI nutrition companion that joins you at every meal.',
    ),
    dailyTarget: 2000,
    maxItems: 6,
    foods: [
      food('nasi-kuning', 'Nasi kuning', 'Yellow rice', 480, 14, 70, 15, true),
      food('bakso-sapi', 'Bakso sapi', 'Beef meatball soup', 380, 21, 44, 13),
      food('es-kopi-susu', 'Es kopi susu', 'Iced milk coffee', 220, 5, 32, 8),
      food('sate-ayam', 'Sate ayam', 'Chicken satay', 400, 30, 20, 22),
      food('martabak-manis', 'Martabak manis', 'Sweet martabak', 450, 8, 58, 21),
      food('seblak', 'Seblak', 'Spicy seblak', 380, 10, 52, 15),
      food('bakwan', 'Bakwan', 'Veggie fritters', 280, 4, 26, 18),
      food('telur-ceplok', 'Telur ceplok', 'Fried egg', 90, 6, 0, 7),
      food('es-teh-manis', 'Es teh manis', 'Iced sweet tea', 90, 0, 23, 0, true),
      food('pisang-goreng', 'Pisang goreng', 'Fried bananas', 250, 2, 33, 12),
    ],
    bubbles: {
      empty: tx('Halo! Hari ini makan apa?', 'Hi! What are you eating today?'),
      inviteDesktop: tx('Giliran kamu. Klik atau geser makanannya ke piring.', 'Your turn. Click or drag a food onto the plate.'),
      inviteMobile: tx('Giliran kamu. Ketuk salah satu makanannya.', 'Your turn. Tap any of the foods.'),
      added: tx('{nama}, {kkal} kkal. Kamu masih punya {sisa} kkal hari ini.', '{nama}, {kkal} kcal. You still have {sisa} kcal left today.'),
      removed: tx('Oke, {nama} dikeluarkan. Sisa {sisa} kkal.', 'Okay, took off the {nama}. {sisa} kcal left.'),
      nearTarget: tx('Sisa {sisa} kkal lagi. Hampir pas targetmu.', 'Just {sisa} kcal left. Almost right on target.'),
      overTarget: tx('Hari ini lewat {lewat} kkal. Nggak apa-apa, besok mulai lagi.', 'You are {lewat} kcal over today. That is okay, tomorrow is a fresh start.'),
    },
    labels: {
      thinking: tx('Sebentar…', 'One moment…'),
      shuffle: tx('Isi acak', 'Surprise me'),
      clear: tx('Kosongkan', 'Clear plate'),
    },
    showStoreBadges: true,
    afterTry: { ...DEFAULT_AFTER_TRY },
  },
  dailyLog: {
    title: tx('Kamu yang makan, Gizku yang ingat.', 'You eat, Gizku remembers.'),
    description: tx(
      'Foto makananmu, sisanya biar Gizku. Dari sarapan sampai camilan malam, semuanya tercatat buat kamu.',
      'Snap your food and leave the rest to Gizku. From breakfast to late-night snacks, it is all logged for you.',
    ),
  },
  howItWorks: {
    title: tx('Nemenin kamu, dari foto pertama.', 'With you from the first photo.'),
    cards: [
      card('photo', ['Kamu foto, Gizku kenali', 'You snap, Gizku recognizes'],
        ['Dari kamera atau galeri. Kalori, protein, karbo, dan lemaknya langsung keluar.', 'From your camera or gallery. Calories, protein, carbs and fat show up right away.']),
      {
        ...card('correction', ['Kurang pas? Bilang aja', 'Not quite right? Just say so'],
          ['Tulis koreksinya, Gizku hitung ulang.', 'Type a correction and Gizku recalculates.']),
        userMessage: tx('Nasi kuningnya cuma setengah', 'I only had half the yellow rice'),
        reply: tx('Oke, jadi 240 kkal', 'Got it, 240 kcal then'),
      },
      card('remaining', ['Ngingetin sisa harimu', 'Keeps track of what’s left'],
        ['Target harian dan sisanya selalu kelihatan.', 'Your daily target and what remains are always in view.']),
      card('telegram', ['Lagi malas buka app? Chat aja', 'Don’t feel like opening the app? Just chat'],
        ['Kirim fotonya ke {bot} di Telegram. Hasilnya masuk ke riwayat yang sama.', 'Send the photo to {bot} on Telegram. The result lands in the same history.'], 'martabak-manis'),
    ],
  },
  stats: {
    title: tx('Kamu nggak makan sendirian.', 'You’re not eating alone.'),
    items: [
      { id: 'stat_users', source: 'auto', metric: 'users_active', format: 'floor_plus', value: '', label: tx('Pengguna aktif', 'Active users'), status: 'live', resolvedValue: null },
      { id: 'stat_meals', source: 'auto', metric: 'meals_total', format: 'floor_plus', value: '', label: tx('Makanan dianalisa', 'Meals analyzed'), status: 'live', resolvedValue: null },
      // Draf sampai ada data pengujian (keputusan K5).
      { id: 'stat_accuracy', source: 'manual', metric: null, format: 'full', value: '95%', label: tx('Akurasi analisa AI', 'AI analysis accuracy'), status: 'draft', resolvedValue: null },
    ],
  },
  faq: {
    title: tx('Masih penasaran?', 'Still curious?'),
    help: tx('Belum menemukan jawabanmu? Tulis ke', 'Didn’t find your answer? Write to'),
    email: DEFAULT_SUPPORT_EMAIL,
    items: [
      faq('faq_gratis', ['Apakah Gizku gratis?', 'Is Gizku free?'], [
        'Ya. Kamu bisa menganalisa foto makanan setiap hari tanpa biaya, sesuai kuota harian. Kalau butuh lebih, ajukan kenaikan limit langsung dari aplikasi.',
        'Yes. You can analyze food photos every day at no cost, within your daily quota. If you need more, request a higher limit right in the app.',
      ], true),
      faq('faq_akurat', ['Seberapa akurat hasil analisanya?', 'How accurate are the results?'], [
        'Hasilnya berupa estimasi, dipengaruhi kejelasan foto dan porsinya. Kalau ada yang kurang pas, kamu selalu bisa mengoreksinya di Riwayat.',
        'Results are estimates, and they depend on how clear the photo and portion are. If something is off, you can always correct it in History.',
      ]),
      faq('faq_telegram', ['Bisakah saya memakai Gizku lewat Telegram?', 'Can I use Gizku through Telegram?'], [
        'Bisa. Hubungkan akunmu di Pengaturan, bagian Telegram, dengan kode verifikasi. Lalu kirim foto makanan ke bot Gizku, hasilnya otomatis tercatat di Riwayat.',
        'Yes. Connect your account under Settings, Telegram, with a verification code. Then send food photos to the Gizku bot and the results are saved to History automatically.',
      ]),
      faq('faq_data', ['Apakah data makanan saya aman?', 'Is my food data safe?'], [
        'Fotomu dikirim ke layanan AI (Anthropic) untuk dianalisa. Foto dan catatannya dipakai untuk menampilkan riwayat dan ringkasan nutrisimu. Detailnya ada di Kebijakan Privasi.',
        'Your photo is sent to an AI service (Anthropic) for analysis. The photo and your log are used to show your history and nutrition summary. Details are in the Privacy Policy.',
      ]),
    ],
  },
  cta: {
    title: tx('Makan berikutnya, bareng Gizku.', 'Your next meal, with Gizku.'),
    link: { label: tx('atau coba langsung di web', 'or try it on the web'), target: { kind: 'auto' } },
    showBadges: true,
  },
  features: {
    eyebrow: tx(''), title: tx(''), subtitle: tx(''),
    rows: [
      { visual: { kind: 'history', imageUrl: null }, items: [] },
      { visual: { kind: 'telegram', imageUrl: null }, items: [] },
    ],
  },
  testimonials: {
    eyebrow: tx(''), title: tx(''), subtitle: tx(''), autoplay: false, showRating: true, items: [],
  },
  footer: {
    tagline: tx('AI nutrition companion.\nDibuat untuk hidup lebih sehat.', 'AI nutrition companion.\nMade for healthier living.'),
    supportLabel: tx('Bantuan', 'Support'),
    supportEmail: DEFAULT_SUPPORT_EMAIL,
    socials: [
      { id: 'soc_ig', platform: 'instagram', url: 'https://www.instagram.com/gizku_app' },
      { id: 'soc_tg', platform: 'telegram', url: '' },
    ],
    groups: [
      {
        id: 'grp_legal', name: tx('Legal', 'Legal'), kind: 'legal',
        links: [
          { id: 'lnk_terms', label: tx('Syarat & Ketentuan', 'Terms & Conditions'), target: { kind: 'internal', path: '/legal/syarat-ketentuan' } },
          { id: 'lnk_privacy', label: tx('Kebijakan Privasi', 'Privacy Policy'), target: { kind: 'internal', path: '/legal/kebijakan-privasi' } },
        ],
      },
    ],
    legalAutoSync: true,
    copyright: tx('© {tahun} Gizku. Angka kalori di halaman ini contoh estimasi.', '© {tahun} Gizku. Calorie figures on this page are sample estimates.'),
  },
}

export function cloneDefault(): LandingContent {
  return JSON.parse(JSON.stringify(DEFAULT_CONTENT)) as LandingContent
}
