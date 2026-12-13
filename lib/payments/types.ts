import type { premiumOrders } from '@/drizzle/schema'

export type PremiumOrder = typeof premiumOrders.$inferSelect

export type CheckoutResult = { checkoutUrl: string; providerRef?: string; allowedHosts: string[] }
export type WebhookEvent = { orderRef: string; status: 'paid' | 'failed' | 'expired'; amountIdr: number; method?: string; raw: unknown }

/**
 * Adapter Payment Gateway. Menambah PG baru = menulis adapter baru + mendaftarkannya di `lib/payments/index.ts`;
 * API (/api/premium) dan app tidak berubah (app hanya membuka `checkoutUrl` dari server).
 */
export interface PaymentAdapter {
  name: string
  /** Kredensial env lengkap? */
  isConfigured(): boolean
  createCheckout(order: PremiumOrder, ctx: { checkoutUrlTemplate: string; returnUrl: string; user: { email: string | null } }): Promise<CheckoutResult>
  /** Verifikasi tanda tangan lalu urai webhook. Lempar `WebhookAuthError` bila tanda tangan salah. */
  parseWebhook?(req: Request, rawBody: string): Promise<WebhookEvent>
  fetchStatus?(order: PremiumOrder): Promise<'pending' | 'paid' | 'failed' | 'expired'>
  cancel?(order: PremiumOrder): Promise<void>
}

export class WebhookAuthError extends Error {}
export class WebhookPayloadError extends Error {}
