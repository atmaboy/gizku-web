import {
  smallint,
  pgTable, uuid, text, integer, numeric, boolean,
  serial, date, jsonb, timestamp, bigint, index, uniqueIndex, primaryKey, char, type AnyPgColumn } from 'drizzle-orm/pg-core'
import { relations } from 'drizzle-orm'

import type { EmailBlock } from '../lib/blastEmailBlocks'
import type { NotificationBlock } from '../lib/notificationBlocks'

export const adminConfig = pgTable('admin_config', {
  id:        serial('id').primaryKey(),
  key:       text('key').unique().notNull(),
  value:     text('value'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
})

export const users = pgTable('users', {
  id:           uuid('id').primaryKey().defaultRandom(),
  username:     text('username').unique().notNull(),
  passwordHash: text('password_hash').notNull(),
  email:        text('email').unique(),
  dailyLimit:   integer('daily_limit'),
  isActive:     boolean('is_active').default(true).notNull(),
  lastLoginAt:  timestamp('last_login_at', { withTimezone: true }),
  createdAt:    timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:    timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),

  passwordChangedAt:  timestamp('password_changed_at', { withTimezone: true }),
  passwordChangedBy:  text('password_changed_by'),
  mustChangePassword: boolean('must_change_password').default(false).notNull(),
  adminResetBy:       text('admin_reset_by'),

  emailVerifiedAt:    timestamp('email_verified_at', { withTimezone: true }),

  betaOptinAndroid:   boolean('beta_optin_android').default(false).notNull(),
  betaOptinAndroidAt: timestamp('beta_optin_android_at', { withTimezone: true }),

  // Goals & Statistik (sql/025)
  gender:         text('gender'), // 'm' | 'f'
  birthDate:      date('birth_date', { mode: 'string' }),
  statsSeenAt:    timestamp('stats_seen_at', { withTimezone: true }),
  premiumUntil:   timestamp('premium_until', { withTimezone: true }), // null = belum Premium
  deletedAt:      timestamp('deleted_at', { withTimezone: true }), // user menghapus akunnya (sql/029)
  // Ganti email pada akun terverifikasi: alamat baru menunggu di sini sampai tautannya dibuka (sql/033).
  pendingEmail:   text('pending_email'),
  pendingEmailAt: timestamp('pending_email_at', { withTimezone: true }),
  emailBlastStoppedAt: timestamp('email_blast_stopped_at', { withTimezone: true }), // tidak menerima email blast (sql/035)
}, t => ({ usernameIdx: index('idx_users_username').on(t.username) }))

export const meals = pgTable('meals', {
  id:            uuid('id').primaryKey().defaultRandom(),
  userId:        uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  dishNames:     text('dish_names').array().notNull().default([]),
  totalCalories: integer('total_calories').notNull().default(0),
  totalProtein:  numeric('total_protein', { precision: 7, scale: 2 }).notNull().default('0'),
  totalCarbs:    numeric('total_carbs',   { precision: 7, scale: 2 }).notNull().default('0'),
  totalFat:      numeric('total_fat',     { precision: 7, scale: 2 }).notNull().default('0'),
  imageUrl:      text('image_url'),
  imageHash:     text('image_hash'), // sha256 of the analyzed image, for duplicate-submission dedup
  rawAnalysis:   jsonb('raw_analysis'),
  source:        text('source').notNull().default('web'), // 'web' | 'telegram' | 'app-ios' | 'app-android'
  // sql/037: hanya untuk source='web' (lib/webClient.ts)
  webOs:         text('web_os'),      // 'ios' | 'android' | 'desktop'
  webBrowser:    text('web_browser'),
  loggedAt:      timestamp('logged_at', { withTimezone: true }).defaultNow().notNull(),
  // Waktu scan asli; tidak pernah diubah. logged_at bisa dipindah user (maks. 24 jam setelah scan, lihat lib/mealDate.ts).
  scannedAt:     timestamp('scanned_at', { withTimezone: true }).defaultNow().notNull(),
  // Soft delete: diisi saat user menghapus riwayat. Baris tetap ada supaya backoffice bisa menampilkannya
  // (ditandai "dihapus"), tapi TIDAK boleh ikut hitungan user mana pun — selalu filter dengan `liveMeal`
  // (lib/mealQuery.ts). Dihapus permanen oleh cron prune-deleted-meals setelah MEAL_DELETED_RETENTION_DAYS.
  deletedAt:     timestamp('deleted_at', { withTimezone: true }),
  // Foto ulang: id makanan yang menggantikan baris ini (selalu bersama deletedAt), sql/032.
  replacedBy:    uuid('replaced_by').references((): AnyPgColumn => meals.id, { onDelete: 'set null' }),
}, t => ({
  replacedIdx: index('idx_meals_replaced_by').on(t.replacedBy),
  userIdx:   index('idx_meals_user_id').on(t.userId),
  loggedIdx: index('idx_meals_logged_at').on(t.loggedAt),
  sourceIdx: index('idx_meals_source').on(t.source),
  hashIdx:   index('idx_meals_user_hash').on(t.userId, t.imageHash),
}))

export const dailyUsage = pgTable('daily_usage', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  date:   date('date').notNull(),
  count:  integer('count').notNull().default(0),
}, t => ({ pk: primaryKey({ columns: [t.userId, t.date] }) }))

export const reports = pgTable('reports', {
  id:        uuid('id').primaryKey().defaultRandom(),
  userId:    uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  username:  text('username'),
  message:   text('message').notNull(),
  // 'open' | 'replied' | 'waiting' (menunggu user) | 'done' — 'replied'/
  // 'waiting' only apply to source: 'email' (helpdesk reply pipeline).
  status:    text('status').notNull().default('open'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),

  // Origin of the report — 'app' (in-app feedback form, default) or 'email'
  // (inbound to support@..., see app/api/webhooks/resend-inbound). Only
  // 'email' reports carry the fields below — used to reply in-thread
  // (In-Reply-To/References headers on the outbound reply, see
  // lib/reportReplyEmail.ts).
  source:         text('source').notNull().default('app'),
  fromEmail:      text('from_email'),
  emailMessageId: text('email_message_id'),
  emailSubject:   text('email_subject'),

  // Sequential, human-facing reference (every report, both sources — DB
  // auto-assigns via a sequence). Embedded as `[GZK-{n}]` in outbound reply
  // subjects (see lib/reportTicket.ts) and parsed back out of inbound
  // replies to match them to the right thread — far more reliable than
  // depending on mail providers to round-trip In-Reply-To/References intact.
  ticketNumber: serial('ticket_number').notNull().unique(),

  // 'report' (laporan biasa) | 'plan_feedback' (feedback paket Premium dari sheet di app, sql/028)
  kind:   text('kind').notNull().default('report'),
  rating: smallint('rating'),
  meta:   jsonb('meta'),
}, t => ({
  statusIdx: index('idx_reports_status').on(t.status),
  sourceIdx: index('idx_reports_source').on(t.source),
}))

// ── Report Messages ──────────────────────────────────────────────────────────
// Reply thread for a report. The report's own `message`/`createdAt` are the
// thread's first entry (sender 'user') and are NOT duplicated here — rows in
// this table are every message AFTER that (admin replies, and in future,
// inbound follow-up emails).
export const reportMessages = pgTable('report_messages', {
  id:             uuid('id').primaryKey().defaultRandom(),
  reportId:       uuid('report_id').notNull().references(() => reports.id, { onDelete: 'cascade' }),
  sender:         text('sender').notNull(), // 'admin' | 'user'
  body:           text('body').notNull(),
  // Message-ID of the outbound email this row represents (set on admin
  // sends) — chained into the NEXT reply's In-Reply-To/References headers.
  emailMessageId: text('email_message_id'),
  createdAt:      timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({ reportIdx: index('idx_report_messages_report_id').on(t.reportId) }))

// ── Report Attachments ───────────────────────────────────────────────────────
export const reportAttachments = pgTable('report_attachments', {
  id:        uuid('id').primaryKey().defaultRandom(),
  messageId: uuid('message_id').notNull().references(() => reportMessages.id, { onDelete: 'cascade' }),
  kind:      text('kind').notNull(), // 'image' | 'video'
  url:       text('url').notNull(),
  sizeBytes: integer('size_bytes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({ messageIdx: index('idx_report_attachments_message_id').on(t.messageId) }))

export const maintenanceConfig = pgTable('maintenance_config', {
  id:          serial('id').primaryKey(),
  enabled:     boolean('enabled').notNull().default(false),
  title:       text('title').notNull().default('NutriLog sedang dalam perbaikan'),
  description: text('description').notNull().default('Kami sedang melakukan peningkatan sistem.'),
  updatedAt:   timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const landingContent = pgTable('landing_content', {
  id:         serial('id').primaryKey(),
  section:    text('section').notNull(),
  slug:       text('slug').unique().notNull(),
  title:      text('title').notNull().default(''),
  subtitle:   text('subtitle'),
  body:       text('body'),
  meta:       jsonb('meta'),
  isActive:   boolean('is_active').notNull().default(true),
  sortOrder:  integer('sort_order').notNull().default(0),
  createdAt:  timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  sectionIdx: index('idx_landing_section').on(t.section),
  activeIdx:  index('idx_landing_active').on(t.isActive, t.section, t.sortOrder),
}))

// ── Landing Builder (sql/018) ────────────────────────────────────────────────
// Whole landing page config as one Zod-validated JSON document
// (lib/landing/schema.ts). Two rows: 'draft' (backoffice autosave, optimistic
// lock on `revision`) and 'published' (what visitors see). Publishing copies
// draft → published in one transaction and appends a history snapshot.
export const landingPage = pgTable('landing_page', {
  state:         text('state').primaryKey(),              // 'draft' | 'published'
  content:       jsonb('content').notNull(),
  schemaVersion: integer('schema_version').notNull().default(1),
  revision:      integer('revision').notNull().default(1),
  updatedBy:     text('updated_by'),
  updatedAt:     timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  publishedAt:   timestamp('published_at', { withTimezone: true }),
})

export const landingPageHistory = pgTable('landing_page_history', {
  id:            serial('id').primaryKey(),
  content:       jsonb('content').notNull(),
  schemaVersion: integer('schema_version').notNull(),
  publishedBy:   text('published_by'),
  publishedAt:   timestamp('published_at', { withTimezone: true }).defaultNow().notNull(),
  changeSummary: jsonb('change_summary'),
}, t => ({
  publishedIdx: index('idx_landing_history_published_at').on(t.publishedAt),
}))

// ── Email Verification Tokens ────────────────────────────────────────────────
// Single-use tokens sent via email on register / email change, consumed by
// GET /verify?token=XXX. Only the sha256 hash is stored (mirrors passwordHash
// pattern) — the raw token lives only in the emailed link. Old tokens are not
// deleted when a new one is issued; they stay valid until they expire or are
// consumed, so a resend never silently breaks a link already in someone's inbox.
export const passwordResetTokens = pgTable('password_reset_tokens', {
  id:         uuid('id').primaryKey().defaultRandom(),
  userId:     uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash:  text('token_hash').notNull(),
  email:      text('email').notNull(), // email tujuan; tautan gugur kalau email akun berubah
  expiresAt:  timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt:  timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  tokenHashIdx:   index('idx_password_reset_tokens_token_hash').on(t.tokenHash),
  userCreatedIdx: index('idx_password_reset_tokens_user_created').on(t.userId, t.createdAt),
}))

export const emailVerificationTokens = pgTable('email_verification_tokens', {
  id:         uuid('id').primaryKey().defaultRandom(),
  userId:     uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash:  text('token_hash').unique().notNull(),
  email:      text('email').notNull(),
  expiresAt:  timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt:  timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  userIdx:      index('idx_email_verification_tokens_user_id').on(t.userId),
  tokenHashIdx: index('idx_email_verification_tokens_token_hash').on(t.tokenHash),
  userCreatedIdx: index('idx_email_verification_tokens_user_created').on(t.userId, t.createdAt),
}))

// ── Telegram Users ────────────────────────────────────────────────────────────
export const telegramUsers = pgTable('telegram_users', {
  telegramId:   bigint('telegram_id', { mode: 'bigint' }).primaryKey(),
  userId:       uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  username:     text('username'),
  firstName:    text('first_name'),
  dailyCount:   integer('daily_count').notNull().default(0),
  lastUsedDate: date('last_used_date'),
  createdAt:    timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:    timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  userIdx: index('idx_telegram_users_user_id').on(t.userId),
}))

// ── Telegram Link Tokens ──────────────────────────────────────────────────────
// Short-lived OTP tokens used to link a Telegram account to a Gizku web account.
// Flow: web POST /api/telegram/link → generates token → user sends to bot
//       bot GET /api/telegram/verify?token=XXX&tgId=YYY → links and deletes token
export const telegramLinkTokens = pgTable('telegram_link_tokens', {
  token:     char('token', { length: 6 }).primaryKey(),
  userId:    uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  userIdx:    index('idx_tg_link_tokens_user').on(t.userId),
  expiresIdx: index('idx_tg_link_tokens_expires').on(t.expiresAt),
}))

// ── Push Tokens ───────────────────────────────────────────────────────────────
// Expo push tokens registered by the mobile app, one row per device.
export const pushTokens = pgTable('push_tokens', {
  id:         uuid('id').primaryKey().defaultRandom(),
  userId:     uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  token:      text('token').unique().notNull(),
  platform:   text('platform').notNull(), // 'ios' | 'android'
  provider:   text('provider').notNull().default('expo'), // 'expo' (Expo push token) | 'fcm' (native FCM token, Android only)
  language:   text('language').notNull().default('id'), // 'id' | 'en' — app language on this device, picks push title/body
  deviceId:   text('device_id'), // ID instalasi dari app (X-Device-Id); null = app lama / belum teridentifikasi
  isActive:   boolean('is_active').notNull().default(true),
  createdAt:  timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  userIdx:   index('idx_push_tokens_user_id').on(t.userId),
  activeIdx: index('idx_push_tokens_active').on(t.isActive),
}))

// ── App Clients ──────────────────────────────────────────────────────────────
// Versi app mobile yang dipakai user, dilaporkan app lewat header X-App-* (lihat lib/appClient.ts).
// Satu baris per (user, platform, versi); last_seen_at = terakhir app versi itu terlihat.
export const userAppClients = pgTable('user_app_clients', {
  id:          uuid('id').primaryKey().defaultRandom(),
  userId:      uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  platform:    text('platform').notNull(), // 'android' | 'ios'
  appVersion:  text('app_version').notNull(),
  appBuild:    text('app_build'),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).defaultNow().notNull(),
  lastSeenAt:  timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  uniq:        uniqueIndex('uq_user_app_clients_user_platform_version').on(t.userId, t.platform, t.appVersion),
  userSeenIdx: index('idx_user_app_clients_user_last_seen').on(t.userId, t.lastSeenAt),
}))

// Satu baris per perangkat (ID instalasi acak dari app mobile), dengan versi app terbaru di perangkat itu.
export const userDevices = pgTable('user_devices', {
  id:          uuid('id').primaryKey().defaultRandom(),
  userId:      uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  deviceId:    text('device_id').notNull(),
  platform:    text('platform').notNull(), // 'android' | 'ios'
  appVersion:  text('app_version').notNull(),
  appBuild:    text('app_build'),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).defaultNow().notNull(),
  lastSeenAt:  timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  uniq:        uniqueIndex('uq_user_devices_user_device').on(t.userId, t.deviceId),
  userSeenIdx: index('idx_user_devices_user_last_seen').on(t.userId, t.lastSeenAt),
}))

// Log permintaan ulasan Google Play (in-app review) dari app mobile. Lihat sql/026 untuk arti kolom.
export const reviewPromptLog = pgTable('review_prompt_log', {
  id:          uuid('id').primaryKey().defaultRandom(),
  userId:      uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  deviceId:    text('device_id'),
  platform:    text('platform'),
  appVersion:  text('app_version'),
  event:       text('event').notNull(), // 'requested' | 'completed' | 'error' | 'skipped'
  attempt:     integer('attempt'),
  durationMs:  integer('duration_ms'),
  likelyShown: boolean('likely_shown'),
  skipReason:  text('skip_reason'),
  createdAt:   timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  createdIdx:     index('idx_review_prompt_log_created').on(t.createdAt),
  userCreatedIdx: index('idx_review_prompt_log_user_created').on(t.userId, t.createdAt),
  eventCreatedIdx: index('idx_review_prompt_log_event_created').on(t.event, t.createdAt),
}))

// ── Notification Blasts ──────────────────────────────────────────────────────
// A blast notification batch composed and sent from the admin backoffice,
// over one of three channels: push notification, Telegram (Bot Gizku), or email (Resend).
export const notificationBlasts = pgTable('notification_blasts', {
  id:              uuid('id').primaryKey().defaultRandom(),
  batchName:       text('batch_name').notNull(),
  channel:         text('channel').notNull().default('push'), // 'push' | 'telegram' | 'email'
  title:           text('title').notNull().default(''), // push: notification title; email: subject; empty string for telegram
  body:            text('body').notNull(),
  targetType:      text('target_type').notNull(), // 'all' | 'specific'
  // push/telegram: up to 10 usernames. email: up to 100 raw email addresses. null when targetType = 'all'.
  targetUsernames: text('target_usernames').array(),
  // Sender identity for the 'email' channel only — 'support' | 'marketing' (see lib/email.ts BLAST_SENDERS;
  // 'marketing' is sent as "Gizku Connect <connect@gizku.com>"). Null for push/telegram.
  fromAddress:     text('from_address'),
  // Push v2: English copy (empty = users fall back to title/body), banner image, custom avatar icon,
  // tap destination, and delivery mode. imageUrl is only used for the push banner, never in the inbox.
  titleEn:         text('title_en').notNull().default(''),
  bodyEn:          text('body_en').notNull().default(''),
  imageUrl:        text('image_url'),
  iconUrl:         text('icon_url'),
  linkType:        text('link_type').notNull().default('detail'), // 'detail' | 'screen' | 'url'
  linkValue:       text('link_value'),
  delivery:        text('delivery').notNull().default('push'),    // 'push' (banner + inbox) | 'silent' (inbox only)
  emailBlocks:     jsonb('email_blocks').$type<EmailBlock[]>(),          // isi email dari editor blok (sql/034)
  detailBlocks:    jsonb('detail_blocks').$type<NotificationBlock[]>(),  // isi halaman detail notifikasi (sql/036)
  failureReason:   text('failure_reason'),                         // why the whole blast failed before sending (e.g. link domain no longer whitelisted)
  status:          text('status').notNull().default('scheduled'), // scheduled|sending|completed|cancelled|failed
  scheduledAt:     timestamp('scheduled_at', { withTimezone: true }),
  sentAt:          timestamp('sent_at', { withTimezone: true }),
  createdBy:       text('created_by'),
  targetedCount:   integer('targeted_count').notNull().default(0),
  sentCount:       integer('sent_count').notNull().default(0),
  clickedCount:    integer('clicked_count').notNull().default(0),
  readCount:       integer('read_count').notNull().default(0),
  failedCount:     integer('failed_count').notNull().default(0),
  createdAt:       timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:       timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  statusIdx:      index('idx_notification_blasts_status').on(t.status),
  scheduledIdx:   index('idx_notification_blasts_scheduled_at').on(t.scheduledAt),
  channelIdx:     index('idx_notification_blasts_channel').on(t.channel),
}))

// ── Notification Blast Recipients ────────────────────────────────────────────
// Per-recipient delivery status for a notification blast.
export const notificationBlastRecipients = pgTable('notification_blast_recipients', {
  id:          uuid('id').primaryKey().defaultRandom(),
  blastId:     uuid('blast_id').notNull().references(() => notificationBlasts.id, { onDelete: 'cascade' }),
  // Nullable: a Telegram recipient may never have linked a Gizku account, and an
  // email recipient may be an arbitrary address not tied to any Gizku account.
  userId:      uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  // Set for telegram-channel recipients (linked or not) — null for push, which is always app-account-based.
  telegramUserId: bigint('telegram_user_id', { mode: 'bigint' }).references(() => telegramUsers.telegramId, { onDelete: 'set null' }),
  // Set for email-channel recipients — the literal address targeted (may not match any users.email).
  email:       text('email'),
  pushTokenId: uuid('push_token_id').references(() => pushTokens.id, { onDelete: 'set null' }),
  provider:    text('provider'), // 'fcm' | 'apns' | 'telegram' | 'resend' — set once dispatch resolves a delivery path
  status:      text('status').notNull().default('pending'), // pending|sent|failed|clicked|read|inbox_only
  errorMessage: text('error_message'),
  // Ticket/message id from the provider (Expo push ticket id for push,
  // Telegram message_id for telegram) — needed to look up delivery receipts
  // later, since a provider "accepting" a send isn't the same as it actually
  // being delivered to the device.
  providerMessageId: text('provider_message_id'),
  // Raw response payload from the provider (send ticket, later overwritten
  // by the delivery receipt once checked, or the raw error) — surfaced as-is
  // in the admin detail page for debugging.
  providerResponse: jsonb('provider_response'),
  receiptCheckedAt: timestamp('receipt_checked_at', { withTimezone: true }),
  sentAt:      timestamp('sent_at', { withTimezone: true }),
  clickedAt:   timestamp('clicked_at', { withTimezone: true }),
  readAt:      timestamp('read_at', { withTimezone: true }),
  createdAt:   timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  blastIdx:    index('idx_blast_recipients_blast_id').on(t.blastId),
  userIdx:     index('idx_blast_recipients_user_id').on(t.userId),
  telegramIdx: index('idx_blast_recipients_telegram_user_id').on(t.telegramUserId),
  statusIdx:   index('idx_blast_recipients_status').on(t.blastId, t.status),
}))

// ── User Notifications (inbox) ───────────────────────────────────────────────
// Per-user inbox shown on the app's Notifikasi page. Blast content is snapshotted
// here so editing/deleting a blast later never changes what a user already received.
export const userNotifications = pgTable('user_notifications', {
  id:        uuid('id').primaryKey().defaultRandom(),
  userId:    uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  source:    text('source').notNull().default('blast'), // 'blast' | 'system' (later)
  blastId:   uuid('blast_id').references(() => notificationBlasts.id, { onDelete: 'cascade' }),
  title:     text('title').notNull(),
  body:      text('body').notNull(),
  titleEn:   text('title_en').notNull().default(''),
  bodyEn:    text('body_en').notNull().default(''),
  iconUrl:   text('icon_url'), // null = Gizku logo
  linkType:  text('link_type').notNull().default('detail'),
  linkValue: text('link_value'),
  readAt:    timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  userCreatedIdx: index('idx_user_notifications_user_created').on(t.userId, t.createdAt),
  createdIdx:     index('idx_user_notifications_created').on(t.createdAt),
}))

// ── Link Whitelist ───────────────────────────────────────────────────────────
// Domains a push blast may open in the app's in-app webview. gizku.com (+ subdomains) is the
// undeletable default.
export const linkWhitelist = pgTable('link_whitelist', {
  id:                uuid('id').primaryKey().defaultRandom(),
  domain:            text('domain').unique().notNull(),
  includeSubdomains: boolean('include_subdomains').notNull().default(false),
  isDefault:         boolean('is_default').notNull().default(false),
  createdBy:         text('created_by'),
  createdAt:         timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

// ── Limit Tiers ───────────────────────────────────────────────────────────────
// Admin-configurable add-on packages for "Request Kenaikan Limit Analisa".
// Max 10 rows, enforced in the admin API — not a DB constraint.
export const limitTiers = pgTable('limit_tiers', {
  id:         uuid('id').primaryKey().defaultRandom(),
  label:      text('label').notNull(),
  addPerDay:  integer('add_per_day').notNull(),
  price:      integer('price').notNull(),
  sortOrder:  integer('sort_order').notNull().default(0),
  createdAt:  timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

// ── Limit Requests ────────────────────────────────────────────────────────────
// A user's request to raise their daily food-analysis quota via manual bank
// transfer. Tier fields are snapshotted at submission time so historical
// requests/ledger stay correct even if the tier is later edited or deleted.
export const limitRequests = pgTable('limit_requests', {
  id:            uuid('id').primaryKey().defaultRandom(),
  userId:        uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tierId:        uuid('tier_id').references(() => limitTiers.id, { onDelete: 'set null' }),
  // Snapshot of the tier at submission time
  tierLabel:     text('tier_label').notNull(),
  addPerDay:     integer('add_per_day').notNull(),
  totalPerDay:   integer('total_per_day').notNull(),
  price:         integer('price').notNull(),
  uniqueCode:    integer('unique_code').notNull(),
  totalTransfer: integer('total_transfer').notNull(),
  status:        text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
  submittedAt:   timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
  decidedAt:     timestamp('decided_at', { withTimezone: true }),
  proofImageUrl: text('proof_image_url').notNull(),
  // Sender's declared bank account for the transfer (who it came FROM),
  // used by admins to reconcile incoming transfers alongside the proof
  // image. Nullable — legacy requests submitted before this field shipped
  // won't have it; required-ness for new submissions is enforced in the API.
  senderAccountHolder: text('sender_account_holder'),
  senderAccountNumber: text('sender_account_number'),
  senderBankName: text('sender_bank_name'),
  note:          text('note'),
  rejectReason:  text('reject_reason'),
  rejectNote:    text('reject_note'),
}, t => ({
  userIdx:   index('idx_limit_requests_user_id').on(t.userId),
  statusIdx: index('idx_limit_requests_status').on(t.status),
  codeIdx:   index('idx_limit_requests_unique_code').on(t.uniqueCode, t.status),
}))

// ── Legal Documents ───────────────────────────────────────────────────────────
// Admin-extensible document types (Syarat & Ketentuan, Kebijakan Privasi, ...).
// "terms" and "privacy" ship pre-seeded and builtin=true (cannot be deleted).
export const legalDocumentTypes = pgTable('legal_document_types', {
  id:        uuid('id').primaryKey().defaultRandom(),
  key:       text('key').unique().notNull(),
  label:     text('label').notNull(),
  builtin:   boolean('builtin').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

// Bilingual legal document (Terms, Privacy, or a custom type). Every saved
// row is immediately live — no draft/published status, no revision history.
// `slug` is the identifier the app/backend uses to fetch content by URL.
export const legalDocuments = pgTable('legal_documents', {
  id:         uuid('id').primaryKey().defaultRandom(),
  typeKey:    text('type_key').notNull().references(() => legalDocumentTypes.key, { onDelete: 'restrict' }),
  slug:       text('slug').unique().notNull(),
  titleId:    text('title_id').notNull().default(''),
  bodyHtmlId: text('body_html_id').notNull().default(''),
  titleEn:    text('title_en').notNull().default(''),
  bodyHtmlEn: text('body_html_en').notNull().default(''),
  createdAt:  timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  typeIdx: index('idx_legal_documents_type_key').on(t.typeKey),
  slugIdx: index('idx_legal_documents_slug').on(t.slug),
}))

// Singleton — one description + one disclaimer per language, powering the
// app's "Tentang Aplikasi" (About) screen hero text and disclaimer callout.
export const aboutContent = pgTable('about_content', {
  id:            serial('id').primaryKey(),
  descriptionId: text('description_id').notNull().default(''),
  disclaimerId:  text('disclaimer_id').notNull().default(''),
  descriptionEn: text('description_en').notNull().default(''),
  disclaimerEn:  text('disclaimer_en').notNull().default(''),
  updatedAt:     timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

// Singleton — Closed Beta Tester Android opt-in feature flag + bilingual
// explainer popup content (title, numbered terms, callout) shown to users
// on the registration page before they opt in.
export const betaOptinConfig = pgTable('beta_optin_config', {
  id:        serial('id').primaryKey(),
  enabled:   boolean('enabled').notNull().default(false),
  titleId:   text('title_id').notNull().default(''),
  pointsId:  text('points_id').array().notNull().default([]),
  calloutId: text('callout_id').notNull().default(''),
  titleEn:   text('title_en').notNull().default(''),
  pointsEn:  text('points_en').array().notNull().default([]),
  calloutEn: text('callout_en').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

// ── Relations ─────────────────────────────────────────────────────────────────
export const usersRelations = relations(users, ({ many }) => ({
  meals:                  many(meals),
  dailyUsage:             many(dailyUsage),
  reports:                many(reports),
  telegramUsers:          many(telegramUsers),
  telegramLinkTokens:     many(telegramLinkTokens),
  pushTokens:             many(pushTokens),
  blastRecipients:        many(notificationBlastRecipients),
  limitRequests:          many(limitRequests),
  emailVerificationTokens: many(emailVerificationTokens),
}))
export const emailVerificationTokensRelations = relations(emailVerificationTokens, ({ one }) => ({
  user: one(users, { fields: [emailVerificationTokens.userId], references: [users.id] }),
}))
export const limitTiersRelations = relations(limitTiers, ({ many }) => ({
  requests: many(limitRequests),
}))
export const limitRequestsRelations = relations(limitRequests, ({ one }) => ({
  user: one(users, { fields: [limitRequests.userId], references: [users.id] }),
  tier: one(limitTiers, { fields: [limitRequests.tierId], references: [limitTiers.id] }),
}))
export const mealsRelations = relations(meals, ({ one }) => ({
  user: one(users, { fields: [meals.userId], references: [users.id] }),
}))
export const dailyUsageRelations = relations(dailyUsage, ({ one }) => ({
  user: one(users, { fields: [dailyUsage.userId], references: [users.id] }),
}))
export const reportsRelations = relations(reports, ({ one, many }) => ({
  user:     one(users, { fields: [reports.userId], references: [users.id] }),
  messages: many(reportMessages),
}))
export const reportMessagesRelations = relations(reportMessages, ({ one, many }) => ({
  report:      one(reports, { fields: [reportMessages.reportId], references: [reports.id] }),
  attachments: many(reportAttachments),
}))
export const reportAttachmentsRelations = relations(reportAttachments, ({ one }) => ({
  message: one(reportMessages, { fields: [reportAttachments.messageId], references: [reportMessages.id] }),
}))
export const telegramUsersRelations = relations(telegramUsers, ({ one }) => ({
  user: one(users, { fields: [telegramUsers.userId], references: [users.id] }),
}))
export const telegramLinkTokensRelations = relations(telegramLinkTokens, ({ one }) => ({
  user: one(users, { fields: [telegramLinkTokens.userId], references: [users.id] }),
}))
export const pushTokensRelations = relations(pushTokens, ({ one, many }) => ({
  user:       one(users, { fields: [pushTokens.userId], references: [users.id] }),
  recipients: many(notificationBlastRecipients),
}))
export const notificationBlastsRelations = relations(notificationBlasts, ({ many }) => ({
  recipients: many(notificationBlastRecipients),
}))
export const notificationBlastRecipientsRelations = relations(notificationBlastRecipients, ({ one }) => ({
  blast:        one(notificationBlasts, { fields: [notificationBlastRecipients.blastId], references: [notificationBlasts.id] }),
  user:         one(users, { fields: [notificationBlastRecipients.userId], references: [users.id] }),
  telegramUser: one(telegramUsers, { fields: [notificationBlastRecipients.telegramUserId], references: [telegramUsers.telegramId] }),
  pushToken:    one(pushTokens, { fields: [notificationBlastRecipients.pushTokenId], references: [pushTokens.id] }),
}))

export type User                       = typeof users.$inferSelect
export type NewUser                    = typeof users.$inferInsert
export type Meal                       = typeof meals.$inferSelect
export type Report                     = typeof reports.$inferSelect
export type ReportMessage              = typeof reportMessages.$inferSelect
export type NewReportMessage           = typeof reportMessages.$inferInsert
export type ReportAttachment           = typeof reportAttachments.$inferSelect
export type NewReportAttachment        = typeof reportAttachments.$inferInsert
export type LandingContent             = typeof landingContent.$inferSelect
export type NewLandingContent          = typeof landingContent.$inferInsert
export type LandingPageRow             = typeof landingPage.$inferSelect
export type LandingPageHistoryRow      = typeof landingPageHistory.$inferSelect
export type TelegramUser               = typeof telegramUsers.$inferSelect
export type NewTelegramUser            = typeof telegramUsers.$inferInsert
export type TelegramLinkToken          = typeof telegramLinkTokens.$inferSelect
export type PushToken                  = typeof pushTokens.$inferSelect
export type NewPushToken               = typeof pushTokens.$inferInsert
export type NotificationBlast          = typeof notificationBlasts.$inferSelect
export type NewNotificationBlast       = typeof notificationBlasts.$inferInsert
export type NotificationBlastRecipient = typeof notificationBlastRecipients.$inferSelect
export type NewNotificationBlastRecipient = typeof notificationBlastRecipients.$inferInsert
export type LimitTier                  = typeof limitTiers.$inferSelect
export type NewLimitTier               = typeof limitTiers.$inferInsert
export type LimitRequest               = typeof limitRequests.$inferSelect
export type NewLimitRequest            = typeof limitRequests.$inferInsert
export type LegalDocumentType          = typeof legalDocumentTypes.$inferSelect
export type NewLegalDocumentType       = typeof legalDocumentTypes.$inferInsert
export type LegalDocument              = typeof legalDocuments.$inferSelect
export type NewLegalDocument           = typeof legalDocuments.$inferInsert
export type AboutContent               = typeof aboutContent.$inferSelect
export type BetaOptinConfig            = typeof betaOptinConfig.$inferSelect
export type EmailVerificationToken     = typeof emailVerificationTokens.$inferSelect
export type NewEmailVerificationToken  = typeof emailVerificationTokens.$inferInsert


// Goals & Statistik (sql/025)
export const userGoals = pgTable('user_goals', {
  userId:    uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  kcal:      integer('kcal').notNull(),
  proteinG:  integer('protein_g'), // null = pakai pembagian default
  carbsG:    integer('carbs_g'),
  fatG:      integer('fat_g'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const premiumInterestEvents = pgTable('premium_interest_events', {
  id:        serial('id').primaryKey(),
  userId:    uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  event:     text('event').notNull(), // cta_click | remind_yes | remind_no | macro_tab_locked
  source:    text('source'),          // weekly | monthly | goal_macro | goal
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  userIdx:  index('idx_pie_user').on(t.userId, t.createdAt),
  eventIdx: index('idx_pie_event').on(t.event, t.createdAt),
}))

// Pesanan Premium (sql/027)
export const premiumOrders = pgTable('premium_orders', {
  id:            uuid('id').primaryKey().defaultRandom(),
  orderNo:       text('order_no').notNull().unique(),
  userId:        uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  planKey:       text('plan_key').notNull(),
  months:        integer('months').notNull(),
  priceIdr:      integer('price_idr').notNull(),
  feeIdr:        integer('fee_idr').notNull().default(0),
  totalIdr:      integer('total_idr').notNull(),
  status:        text('status').notNull().default('pending'), // pending | paid | failed | expired | cancelled | requested | declined
  failureReason: text('failure_reason'),
  provider:      text('provider').notNull(),
  providerRef:   text('provider_ref'),
  checkoutUrl:   text('checkout_url'),
  method:        text('method'),
  platform:      text('platform'),
  periodStart:   timestamp('period_start', { withTimezone: true }),
  periodEnd:     timestamp('period_end', { withTimezone: true }),
  expiresAt:     timestamp('expires_at', { withTimezone: true }), // null untuk paket persetujuan (requested)
  paidAt:        timestamp('paid_at', { withTimezone: true }),
  rawLastEvent:  jsonb('raw_last_event'),
  // sql/028: paket persetujuan (Trial)
  durationDays:  integer('duration_days'),
  planKind:      text('plan_kind').notNull().default('paid'), // paid | approval
  source:        text('source'),
  decidedAt:     timestamp('decided_at', { withTimezone: true }),
  decidedBy:     text('decided_by'),
  feedbackMidAt: timestamp('feedback_mid_at', { withTimezone: true }),
  feedbackEndAt: timestamp('feedback_end_at', { withTimezone: true }),
  welcomeSeenAt: timestamp('welcome_seen_at', { withTimezone: true }),
  createdAt:     timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:     timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  userCreatedIdx: index('idx_premium_orders_user_created').on(t.userId, t.createdAt),
}))

// Riwayat pengaturan force / soft update app mobile (sql/031)
export const appUpdateLog = pgTable('app_update_log', {
  id:        uuid('id').primaryKey().defaultRandom(),
  platform:  text('platform').notNull(), // android | ios
  changes:   jsonb('changes').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, t => ({
  createdIdx: index('idx_app_update_log_created').on(t.createdAt),
}))
