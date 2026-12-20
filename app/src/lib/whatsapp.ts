// WhatsApp "tap to open" links (PRD §7). The parent always presses Send.
import { formatRupees } from './money'
import type { Lang } from './types'

const DEFAULT_BILL: Record<Lang, string> = {
  en: 'Thank you for choosing {studio}!\nBill {number}: {total}\nView, print or save your bill here: {link}',
  ta: '{studio}-ஐத் தேர்ந்தெடுத்தமைக்கு நன்றி!\nபில் {number}: {total}\nஉங்கள் பில்லைப் பார்க்க, அச்சிட அல்லது சேமிக்க: {link}',
}

const BALANCE_LINE: Record<Lang, string> = {
  en: '\nBalance to pay: {balance}',
  ta: '\nசெலுத்த வேண்டிய நிலுவை: {balance}',
}

export type WhatsappTemplates = Partial<Record<'bill_en' | 'bill_ta' | 'quotation_en' | 'quotation_ta' | 'reminder_en' | 'reminder_ta', string>>

export function billMessage(opts: {
  lang: Lang
  templates?: WhatsappTemplates
  studio: string
  number: string
  total: number
  balance: number
  link: string
}) {
  const custom = opts.templates?.[`bill_${opts.lang}`]?.trim()
  const template = custom || DEFAULT_BILL[opts.lang]
  const balanceLine = opts.balance > 0 ? BALANCE_LINE[opts.lang].replace('{balance}', formatRupees(opts.balance)) : ''
  return template
    .replaceAll('{studio}', opts.studio)
    .replaceAll('{number}', opts.number)
    .replaceAll('{total}', formatRupees(opts.total))
    .replaceAll('{balance_line}', balanceLine)
    .replaceAll('{balance}', formatRupees(opts.balance))
    .replaceAll('{link}', opts.link)
}

/** With a phone: opens that chat. Without: WhatsApp asks which contact. */
export function whatsappUrl(phone: string | null | undefined, text: string) {
  const digits = (phone ?? '').replace(/\D/g, '').slice(-10)
  const base = digits.length === 10 ? `https://wa.me/91${digits}` : 'https://wa.me/'
  return `${base}?text=${encodeURIComponent(text)}`
}

const DEFAULT_QUOTATION: Record<Lang, string> = {
  en: 'Dear {customer},\nThank you for considering {studio}!\nYour quotation {number}: {total}{valid_line}\nView it here: {link}',
  ta: 'அன்புள்ள {customer},\n{studio}-ஐப் பரிசீலித்தமைக்கு நன்றி!\nஉங்கள் மதிப்பீடு {number}: {total}{valid_line}\nஇங்கே பார்க்கவும்: {link}',
}

const VALID_LINE: Record<Lang, string> = {
  en: '\nValid until {date}',
  ta: '\n{date} வரை செல்லுபடியாகும்',
}

export function quotationMessage(opts: {
  lang: Lang
  templates?: WhatsappTemplates
  customer: string
  studio: string
  number: string
  total: number
  validUntil: string | null // already formatted
  link: string
}) {
  const custom = opts.templates?.[`quotation_${opts.lang}`]?.trim()
  const template = custom || DEFAULT_QUOTATION[opts.lang]
  const validLine = opts.validUntil ? VALID_LINE[opts.lang].replace('{date}', opts.validUntil) : ''
  return template
    .replaceAll('{customer}', opts.customer)
    .replaceAll('{studio}', opts.studio)
    .replaceAll('{number}', opts.number)
    .replaceAll('{total}', formatRupees(opts.total))
    .replaceAll('{valid_line}', validLine)
    .replaceAll('{link}', opts.link)
}

const DEFAULT_REMINDER: Record<Lang, string> = {
  en: 'Dear {customer},\nThis is a gentle reminder from {studio}.\nA balance of {balance} is pending on bill {number}.\nYou can view the bill and pay by UPI here: {link}\nThank you!',
  ta: 'அன்புள்ள {customer},\n{studio}-இலிருந்து ஒரு அன்பான நினைவூட்டல்.\nபில் {number}-ல் {balance} நிலுவையில் உள்ளது.\nபில்லைப் பார்த்து UPI மூலம் இங்கே செலுத்தலாம்: {link}\nநன்றி!',
}

export function reminderMessage(opts: {
  lang: Lang
  templates?: WhatsappTemplates
  customer: string
  studio: string
  number: string
  total: number
  balance: number
  link: string
}) {
  const custom = opts.templates?.[`reminder_${opts.lang}`]?.trim()
  return (custom || DEFAULT_REMINDER[opts.lang])
    .replaceAll('{customer}', opts.customer)
    .replaceAll('{studio}', opts.studio)
    .replaceAll('{number}', opts.number)
    .replaceAll('{total}', formatRupees(opts.total))
    .replaceAll('{balance_line}', '')
    .replaceAll('{balance}', formatRupees(opts.balance))
    .replaceAll('{link}', opts.link)
}

export const DEFAULT_REMINDER_TEMPLATES = DEFAULT_REMINDER
export const DEFAULT_TEMPLATES = DEFAULT_BILL
export const DEFAULT_QUOTATION_TEMPLATES = DEFAULT_QUOTATION

const SUBJECT: Record<'bill' | 'quotation', Record<Lang, string>> = {
  bill: { en: 'Bill {number} from {studio}', ta: '{studio} - பில் {number}' },
  quotation: { en: 'Quotation {number} from {studio}', ta: '{studio} - மதிப்பீடு {number}' },
}

export function emailSubject(kind: 'bill' | 'quotation', lang: Lang, studio: string, number: string) {
  return SUBJECT[kind][lang].replace('{studio}', studio).replace('{number}', number)
}

/** Opens the device's mail app with subject and message filled in; the parent presses Send. */
export function emailUrl(email: string | null | undefined, subject: string, body: string) {
  return `mailto:${encodeURIComponent((email ?? '').trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
