// Shape returned by get_shared_document(token): the same data powers the
// printed bill, the in-app bill page and the customer's share link.
import type { StringKey } from '../i18n/strings'
import type { Lang } from './types'

export type DocLine = { description: string; qty: number; rate: number; discount?: number; details?: string | null }
export type DocEvent = { name: string; date: string; start_time: string | null; end_time: string | null; venue: string | null }
export type DocPayment = { date: string; amount: number; method: string; method_en: string; method_ta: string }

export type SharedStudio = {
  name: string
  address: string
  phone: string
  logo_url: string | null
  upi_id: string
  footer_note_en: string
  footer_note_ta: string
  signature_url?: string | null
  jurisdiction?: string | null
}

export type SharedBill = {
  type: 'bill'
  studio: SharedStudio
  number: string
  date: string
  kind: 'counter' | 'booking'
  cancelled: boolean
  description: string | null
  language: Lang
  discount: number
  discount_label: string | null
  customer: { name: string; phone: string | null; email?: string | null } | null
  lines: DocLine[]
  events: DocEvent[]
  payments: DocPayment[]
  totals: { subtotal: number; total: number; paid: number; balance: number; status: BillStatus }
}

export type SharedQuotation = {
  type: 'quotation'
  studio: SharedStudio
  number: string
  date: string
  valid_until: string | null
  status: string
  language: Lang
  terms: string | null
  discount: number
  discount_label: string | null
  customer: { name: string; phone: string | null; email?: string | null } | null
  lines: DocLine[]
  events: DocEvent[]
  totals: { subtotal: number; total: number }
}

export type SharedDoc = SharedBill | SharedQuotation

export type BillStatus = 'unpaid' | 'part_paid' | 'paid' | 'cancelled'

export const lineAmount = (l: DocLine) => Math.max(Math.round(l.qty * l.rate) - (l.discount ?? 0), 0)

export function formatDate(iso: string, lang: Lang) {
  // iso is a calendar date (YYYY-MM-DD); format without timezone shifts.
  const [y, m, d] = iso.split('-').map(Number)
  return new Intl.DateTimeFormat(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)))
}

export function shareUrl(token: string) {
  return `${window.location.origin}/s/${token}`
}

/** "14:30:00" -> "2:30 PM" */
export function formatTime(t: string | null) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export function formatQty(q: number) {
  return Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/0$/, '')
}

export const BILL_STATUS: Record<BillStatus, { label: StringKey; tone: 'green' | 'amber' | 'grey' | 'blue' }> = {
  paid: { label: 'statusPaid', tone: 'green' },
  part_paid: { label: 'statusPartPaid', tone: 'amber' },
  unpaid: { label: 'statusUnpaid', tone: 'blue' },
  cancelled: { label: 'statusCancelled', tone: 'grey' },
}


export type QuotationStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'expired'

export const QUOTATION_STATUS: Record<QuotationStatus, { label: StringKey; tone: 'green' | 'amber' | 'grey' | 'blue' }> = {
  draft: { label: 'qStatusDraft', tone: 'grey' },
  sent: { label: 'qStatusSent', tone: 'blue' },
  accepted: { label: 'qStatusAccepted', tone: 'green' },
  declined: { label: 'qStatusDeclined', tone: 'amber' },
  expired: { label: 'qStatusExpired', tone: 'grey' },
}
