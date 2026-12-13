import { placeholderAdapter, urlTemplateAdapter } from '@/lib/payments/adapters'
import type { PaymentAdapter } from '@/lib/payments/types'

const ADAPTERS: Record<string, PaymentAdapter> = {
  placeholder: placeholderAdapter,
  url_template: urlTemplateAdapter,
}

export function getAdapter(provider: string): PaymentAdapter | null {
  return ADAPTERS[provider] ?? null
}
export type { PaymentAdapter, PremiumOrder } from '@/lib/payments/types'
