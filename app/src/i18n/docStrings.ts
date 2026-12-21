// Text printed ON bills and quotations. Follows the document's language,
// which can differ from the language of the app screen.
import type { Lang } from '../lib/types'

const en = {
  bill: 'BILL',
  quotation: 'QUOTATION',
  number: 'No.',
  date: 'Date',
  billedTo: 'Billed to',
  item: 'Item',
  qty: 'Qty',
  rate: 'Rate',
  amount: 'Amount',
  subtotal: 'Subtotal',
  discount: 'Discount',
  total: 'Total',
  paid: 'Paid',
  balance: 'Balance due',
  paidStamp: 'PAID',
  cancelledStamp: 'CANCELLED',
  scanToPay: 'Scan to pay {amount}',
  anyUpiApp: 'Any UPI app',
  payments: 'Payments received',
  phone: 'Ph',
  email: 'Email',
  forStudio: 'For {studio}',
  authorisedSignatory: 'Authorised Signatory',
  // Legal line kept in English on Tamil bills too, as on most Indian bills.
  jurisdictionLine: 'Subject to {city} Jurisdiction',
  preparedFor: 'Prepared for',
  validUntil: 'Valid until',
  events: 'Events',
  event: 'Event',
  time: 'Time',
  venue: 'Venue',
  terms: 'Terms',
  expiredStamp: 'EXPIRED',
  declinedStamp: 'DECLINED',
  acceptedStamp: 'ACCEPTED',
}

export type DocKey = keyof typeof en

const ta: Record<DocKey, string> = {
  bill: 'பில்',
  quotation: 'மதிப்பீடு',
  number: 'எண்',
  date: 'தேதி',
  billedTo: 'பெறுநர்',
  item: 'பொருள்',
  qty: 'அளவு',
  rate: 'விலை',
  amount: 'தொகை',
  subtotal: 'கூட்டுத்தொகை',
  discount: 'தள்ளுபடி',
  total: 'மொத்தம்',
  paid: 'செலுத்தியது',
  balance: 'நிலுவைத் தொகை',
  paidStamp: 'செலுத்தப்பட்டது',
  cancelledStamp: 'ரத்து செய்யப்பட்டது',
  scanToPay: '{amount} செலுத்த ஸ்கேன் செய்யவும்',
  anyUpiApp: 'எந்த UPI ஆப்பும்',
  payments: 'பெற்ற தொகைகள்',
  phone: 'போன்',
  email: 'மின்னஞ்சல்',
  forStudio: '{studio} சார்பாக',
  authorisedSignatory: 'அங்கீகரிக்கப்பட்ட கையொப்பம்',
  jurisdictionLine: 'Subject to {city} Jurisdiction',
  preparedFor: 'வாடிக்கையாளர்',
  validUntil: 'செல்லுபடி தேதி',
  events: 'நிகழ்ச்சிகள்',
  event: 'நிகழ்ச்சி',
  time: 'நேரம்',
  venue: 'இடம்',
  terms: 'நிபந்தனைகள்',
  expiredStamp: 'காலாவதியானது',
  declinedStamp: 'நிராகரிக்கப்பட்டது',
  acceptedStamp: 'ஏற்கப்பட்டது',
}

export function docT(lang: Lang, key: DocKey, vars?: Record<string, string>) {
  let s = (lang === 'ta' ? ta : en)[key]
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v)
  return s
}
