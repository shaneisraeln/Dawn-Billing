// Row shapes of the database tables (see supabase/migrations). Money is paise.

export type Lang = 'en' | 'ta'

export type StudioSettings = {
  id: true
  name: string
  address: string
  phone: string
  logo_url: string | null
  signature_url: string | null
  jurisdiction: string
  upi_id: string
  default_language: Lang
  quotation_terms_en: string
  quotation_terms_ta: string
  footer_note_en: string
  footer_note_ta: string
  quotation_valid_days: number
  whatsapp_templates: Partial<Record<'bill_en' | 'bill_ta' | 'quotation_en' | 'quotation_ta' | 'reminder_en' | 'reminder_ta', string>>
}

export type Named = { name_en: string; name_ta: string; sort_order: number; active: boolean }

export type ItemCategory = Named & { id: string }
export type EventType = Named & { id: string }
export type PaymentMethod = Named & { code: string; shows_upi_qr: boolean }

export type DiscountPreset = Named & {
  id: string
  kind: 'percent' | 'amount'
  value: number // percent: basis points (10% = 1000); amount: paise
  applies_to: 'any' | 'counter' | 'wedding'
}

export type Item = Named & {
  id: string
  category_id: string | null
  price: number
  kind: 'counter' | 'wedding'
  quick_tap: boolean
  unit: string
  description: string
}

export type Package = {
  id: string
  name_en: string
  name_ta: string
  description_en: string
  description_ta: string
  price: number
  sort_order: number
  active: boolean
}

export type PackageLine = {
  id?: string
  package_id?: string
  description_en: string
  description_ta: string
  qty: number
  rate: number
  sort_order: number
}

/** Tamil name when the app is in Tamil and one exists, else English. */
export function nameOf(row: { name_en: string; name_ta: string }, lang: Lang) {
  return lang === 'ta' && row.name_ta.trim() ? row.name_ta : row.name_en
}
