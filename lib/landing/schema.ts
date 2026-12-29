/**
 * Landing Builder — single source of truth for the shape of the landing page
 * document stored in `landing_page.content` (sql/018).
 *
 * Two levels of validation:
 *  - `LandingContent` (this file) — structural. Used for every autosave PATCH
 *    and every read, so it is deliberately lenient on copy length: an admin
 *    must be able to save a 178-char SEO description as a draft and see the
 *    counter turn red (Acceptance #9).
 *  - `validateForPublish()` (lib/landing/publish-rules.ts) — the spec's hard
 *    limits and publish rules, run on "Terbitkan".
 *
 * Hard caps here (`CAP`) only exist to stop garbage/abuse, never to enforce
 * copywriting limits.
 */
import { z } from 'zod'
import { DEFAULT_AFTER_TRY, DEFAULT_SCREEN_IMAGE } from './fallbacks'
import { upgradeV1 } from './upgrade'

export const SCHEMA_VERSION = 2

/**
 * Middle sections — sortable and hideable. Header & footer are locked.
 * `features` and `testimonials` are kept but hidden by default (decision K7).
 */
export const SECTION_KEYS = ['hero', 'dailyLog', 'howItWorks', 'stats', 'faq', 'cta', 'features', 'testimonials'] as const
export type SectionKey = typeof SECTION_KEYS[number]
export const SectionKey = z.enum(SECTION_KEYS)

/** Every page of the builder, in display order. */
export const BUILDER_SECTIONS = ['header', ...SECTION_KEYS, 'footer'] as const
export type BuilderSection = typeof BUILDER_SECTIONS[number]

export const SECTION_LABELS: Record<BuilderSection, string> = {
  header: 'Header & Navigasi',
  hero: 'Hero & piring',
  dailyLog: 'Catatan harian',
  stats: 'Statistik',
  howItWorks: 'Cara pakai',
  features: 'Fitur',
  testimonials: 'Testimoni',
  faq: 'FAQ',
  cta: 'CTA & Download',
  footer: 'Footer',
}

/** URL slug of each builder page (/admin/landing/[slug]). */
export const SECTION_SLUGS: Record<BuilderSection, string> = {
  header: 'header',
  hero: 'hero',
  dailyLog: 'catatan-harian',
  stats: 'statistik',
  howItWorks: 'cara-kerja',
  features: 'fitur',
  testimonials: 'testimoni',
  faq: 'faq',
  cta: 'cta',
  footer: 'footer',
}
export function sectionFromSlug(slug: string): BuilderSection | null {
  const hit = (Object.entries(SECTION_SLUGS) as [BuilderSection, string][]).find(([, s]) => s === slug)
  return hit ? hit[0] : null
}

/** In-page anchor (without #) each section renders with. */
export const SECTION_ANCHORS: Record<SectionKey, string> = {
  hero: 'top',
  dailyLog: 'catatan',
  stats: 'angka',
  howItWorks: 'cara',
  features: 'fitur',
  testimonials: 'testimoni',
  faq: 'faq',
  cta: 'mulai',
}

const CAP = { short: 200, text: 2000, url: 2048, html: 10000 } as const

const str = (max: number = CAP.short) => z.string().max(max)
/** Teks dua bahasa. */
const txt = (max: number = CAP.short) => z.object({ id: str(max), en: str(max) })
const Id = z.string().min(1).max(64)

// ── Links ────────────────────────────────────────────────────────────────────
export const LinkTarget = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('section'), section: SectionKey }),
  z.object({ kind: z.literal('internal'), path: str(CAP.url) }),
  z.object({ kind: z.literal('external'), url: str(CAP.url) }),
  // guest → settings.ctaUrlGuest, logged in → settings.ctaUrlAuth
  z.object({ kind: z.literal('auto') }),
])
export type LinkTarget = z.infer<typeof LinkTarget>

export const Link = z.object({ label: txt(), target: LinkTarget })
export type Link = z.infer<typeof Link>

// ── Shared pieces ────────────────────────────────────────────────────────────
export const ICON_KEYS = [
  'camera', 'sparkle', 'chart', 'scan', 'history', 'send', 'bolt', 'globe',
  'shield', 'heart', 'clock', 'bell', 'utensils', 'target',
] as const
export const IconKey = z.enum(ICON_KEYS)
export type IconKey = z.infer<typeof IconKey>

export const STORE_KEYS = ['appStore', 'googlePlay', 'telegram'] as const
export const StoreKey = z.enum(STORE_KEYS)
export type StoreKey = z.infer<typeof StoreKey>

export const ItemStatus = z.enum(['live', 'draft'])
export type ItemStatus = z.infer<typeof ItemStatus>

/** Built-in React mockups (not images) + an uploaded image. */
export const VISUAL_KINDS = ['analysis', 'history', 'telegram', 'image'] as const
export const Visual = z.object({
  kind: z.enum(VISUAL_KINDS),
  imageUrl: str(CAP.url).nullable(),
})
export type Visual = z.infer<typeof Visual>

// ── Settings (global) ────────────────────────────────────────────────────────
export const STORE_STATUS = ['live', 'soon', 'hidden'] as const
export const StoreStatus = z.enum(STORE_STATUS)
export type StoreStatus = z.infer<typeof StoreStatus>
const StoreLink = z.object({ status: StoreStatus, url: str(CAP.url) })
export const Settings = z.object({
  ctaUrlGuest: str(CAP.url),
  ctaUrlAuth: str(CAP.url),
  stores: z.object({ appStore: StoreLink, googlePlay: StoreLink, telegram: StoreLink }),
  seo: z.object({
    title: txt(),
    description: txt(CAP.text),
    ogImageUrl: str(CAP.url).nullable(),
  }),
  /** `/en` hanya hidup kalau ini aktif (diperiksa saat terbit). */
  enPublished: z.boolean(),
})
export type Settings = z.infer<typeof Settings>

// ── Sections ─────────────────────────────────────────────────────────────────
export const NavItem = z.object({ id: Id, label: txt(), target: LinkTarget, active: z.boolean() })
export type NavItem = z.infer<typeof NavItem>

export const Header = z.object({
  brandName: str(),
  logoUrl: str(CAP.url).nullable(),
  nav: z.array(NavItem).max(10),
  button: Link,
  sticky: z.boolean(),
  showLanguageSwitch: z.boolean(),
})
export type Header = z.infer<typeof Header>

/** Stiker bawaan (digambar di components/landing/sections/stickers.tsx). */
export const STICKER_KEYS = [
  'nasi-kuning', 'bakso-sapi', 'es-kopi-susu', 'sate-ayam', 'martabak-manis',
  'seblak', 'bakwan', 'telur-ceplok', 'es-teh-manis', 'pisang-goreng',
] as const
export const StickerKey = z.enum(STICKER_KEYS)
export type StickerKey = z.infer<typeof StickerKey>

const num = z.number().int().min(0).max(5000)
export const Food = z.object({
  id: Id,
  sticker: StickerKey,
  name: txt(),
  kcal: num, p: num, c: num, f: num,
  /** Masuk piring sendiri saat halaman dibuka. */
  initial: z.boolean(),
})
export type Food = z.infer<typeof Food>

export const BUBBLE_KEYS = ['empty', 'inviteDesktop', 'inviteMobile', 'added', 'removed', 'nearTarget', 'overTarget'] as const
export type BubbleKey = typeof BUBBLE_KEYS[number]

export const Hero = z.object({
  wordLeft: txt(),
  wordRight: txt(),
  tagline: txt(CAP.text),
  dailyTarget: z.number().int().min(500).max(10000),
  maxItems: z.number().int().min(1).max(8),
  foods: z.array(Food).max(10),
  bubbles: z.object({
    empty: txt(), inviteDesktop: txt(), inviteMobile: txt(), added: txt(),
    removed: txt(), nearTarget: txt(), overTarget: txt(),
  }),
  labels: z.object({ thinking: txt(), shuffle: txt(), clear: txt() }),
  showStoreBadges: z.boolean(),
  /** Ajakan di samping tombol, setelah pengunjung mengubah isi piring. */
  afterTry: txt().default(DEFAULT_AFTER_TRY),
})
export type Hero = z.infer<typeof Hero>

export const DailyLog = z.object({ title: txt(), description: txt(CAP.text) })
export type DailyLog = z.infer<typeof DailyLog>

export const STAT_METRICS = ['users_active', 'users_login_30d', 'meals_total'] as const
export const StatMetric = z.enum(STAT_METRICS)
export type StatMetric = z.infer<typeof StatMetric>
export const StatFormat = z.enum(['floor_plus', 'full'])
export type StatFormat = z.infer<typeof StatFormat>

export const StatItem = z.object({
  id: Id,
  source: z.enum(['auto', 'manual']),
  metric: StatMetric.nullable(),
  format: StatFormat,
  value: str(),
  label: txt(),
  /** Angka manual yang belum terbukti disimpan sebagai draf (tidak tampil). */
  status: z.enum(['live', 'draft']),
  /** Written at publish time for `auto` items — the public page never counts. */
  resolvedValue: str().nullable(),
})
export type StatItem = z.infer<typeof StatItem>

export const Stats = z.object({
  title: txt(),
  items: z.array(StatItem).max(8),
})
export type Stats = z.infer<typeof Stats>

export const CARD_KINDS = ['photo', 'correction', 'remaining', 'telegram'] as const
export const HowCard = z.object({
  id: Id,
  kind: z.enum(CARD_KINDS),
  title: txt(),
  description: txt(CAP.text),
  sticker: StickerKey.nullable(),
  /** Hanya dipakai kartu `photo`: gambar layar app, satu per bahasa. */
  screenImage: txt().default(DEFAULT_SCREEN_IMAGE),
  /** Hanya dipakai kartu `correction`. */
  userMessage: txt(),
  reply: txt(),
})
export type HowCard = z.infer<typeof HowCard>

export const HowItWorks = z.object({
  title: txt(),
  cards: z.array(HowCard).max(4),
})
export type HowItWorks = z.infer<typeof HowItWorks>

export const Feature = z.object({ id: Id, icon: IconKey, title: txt(), description: txt(CAP.text) })
export type Feature = z.infer<typeof Feature>
export const FeatureRow = z.object({ visual: Visual, items: z.array(Feature).max(8) })
export type FeatureRow = z.infer<typeof FeatureRow>

export const Features = z.object({
  eyebrow: txt(),
  title: txt(),
  subtitle: txt(CAP.text),
  rows: z.tuple([FeatureRow, FeatureRow]),
})
export type Features = z.infer<typeof Features>

export const Testimonial = z.object({
  id: Id,
  name: str(),
  city: str(),
  rating: z.number().int().min(1).max(5),
  quote: txt(CAP.text),
  avatarUrl: str(CAP.url).nullable(),
  /** ISO timestamp the admin ticked "pengguna sudah mengizinkan". Required for live. */
  consentAt: z.string().max(40).nullable(),
  status: ItemStatus,
})
export type Testimonial = z.infer<typeof Testimonial>

export const Testimonials = z.object({
  eyebrow: txt(),
  title: txt(),
  subtitle: txt(CAP.text),
  autoplay: z.boolean(),
  showRating: z.boolean(),
  items: z.array(Testimonial).max(50),
})
export type Testimonials = z.infer<typeof Testimonials>

export const FaqItem = z.object({
  id: Id,
  question: txt(),
  answerHtml: txt(CAP.html),
  openDefault: z.boolean(),
  status: ItemStatus,
})
export type FaqItem = z.infer<typeof FaqItem>

export const Faq = z.object({
  title: txt(),
  /** Kalimat sebelum alamat email bantuan. */
  help: txt(CAP.text),
  email: str(),
  items: z.array(FaqItem).max(50),
})
export type Faq = z.infer<typeof Faq>

export const Cta = z.object({
  title: txt(),
  /** Tautan teks di bawah badge ("atau coba langsung di web"). */
  link: Link,
  showBadges: z.boolean(),
})
export type Cta = z.infer<typeof Cta>

// Order = the order offered in the builder. `linkedin` is kept only so older
// drafts still parse; new links use the 8 platforms above it.
export const SOCIAL_PLATFORMS = ['telegram', 'instagram', 'facebook', 'x', 'threads', 'youtube', 'whatsapp', 'tiktok', 'linkedin'] as const
export type SocialPlatform = typeof SOCIAL_PLATFORMS[number]
export const SOCIAL_LABELS: Record<SocialPlatform, string> = {
  telegram: 'Telegram', instagram: 'Instagram', facebook: 'Facebook', x: 'Twitter / X', threads: 'Threads',
  youtube: 'YouTube', whatsapp: 'WhatsApp', tiktok: 'TikTok', linkedin: 'LinkedIn',
}
export const Social = z.object({
  id: Id,
  platform: z.enum(SOCIAL_PLATFORMS),
  /** Ignored for telegram — it follows settings.stores.telegram.url. */
  url: str(CAP.url),
})
export type Social = z.infer<typeof Social>

export const FooterLink = Link.extend({ id: Id })
export type FooterLink = z.infer<typeof FooterLink>
export const LinkGroup = z.object({
  id: Id,
  name: txt(),
  /** `legal` groups can mirror the active Legal Documents (footer.legalAutoSync). */
  kind: z.enum(['custom', 'legal']),
  links: z.array(FooterLink).max(20),
})
export type LinkGroup = z.infer<typeof LinkGroup>

export const Footer = z.object({
  /** Baris baru = baris kedua. */
  tagline: txt(CAP.text),
  supportLabel: txt(),
  supportEmail: str(),
  socials: z.array(Social).max(10),
  groups: z.array(LinkGroup).max(8),
  legalAutoSync: z.boolean(),
  /** `{tahun}` is replaced with the current year at render time. */
  copyright: txt(),
})
export type Footer = z.infer<typeof Footer>

const Visibility = z.object(
  Object.fromEntries(SECTION_KEYS.map(k => [k, z.boolean()])) as Record<SectionKey, z.ZodBoolean>,
)
export type Visibility = Record<SectionKey, boolean>

export const LandingContent = z.object({
  order: z.array(SectionKey).length(SECTION_KEYS.length).refine(
    o => new Set(o).size === SECTION_KEYS.length,
    { message: 'Urutan section harus berisi semua section, masing-masing sekali' },
  ),
  visibility: Visibility,
  settings: Settings,
  header: Header,
  hero: Hero,
  dailyLog: DailyLog,
  stats: Stats,
  howItWorks: HowItWorks,
  features: Features,
  testimonials: Testimonials,
  faq: Faq,
  cta: Cta,
  footer: Footer,
})
export type LandingContent = z.infer<typeof LandingContent>

/** Top-level keys an autosave PATCH may target, each with its own sub-schema. */
export const PATCH_PATHS = {
  order: LandingContent.shape.order,
  visibility: Visibility,
  settings: Settings,
  header: Header,
  hero: Hero,
  dailyLog: DailyLog,
  stats: Stats,
  howItWorks: HowItWorks,
  features: Features,
  testimonials: Testimonials,
  faq: Faq,
  cta: Cta,
  footer: Footer,
} as const
export type PatchPath = keyof typeof PATCH_PATHS
export const PatchPath = z.enum(Object.keys(PATCH_PATHS) as [PatchPath, ...PatchPath[]])

/**
 * Upgrade an older stored document to the current SCHEMA_VERSION before
 * parsing — no SQL migration needed. Draft, published and history all go
 * through this.
 */
export function upgradeContent(raw: unknown, version: number): unknown {
  return version < 2 ? upgradeV1(raw) : raw
}

/** Parse a stored document (throws a ZodError if it doesn't fit). */
export function parseStoredContent(raw: unknown, version = SCHEMA_VERSION): LandingContent {
  return LandingContent.parse(upgradeContent(raw, version))
}

/** Short random id for list items (stable across drag & diff). */
export function newId(prefix = 'i'): string {
  const rnd = Math.random().toString(36).slice(2, 8)
  return `${prefix}_${Date.now().toString(36)}${rnd}`
}
