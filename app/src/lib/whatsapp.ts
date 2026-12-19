// WhatsApp "tap to open" links (PRD §7). The parent always presses Send.
import { formatRupees } from './money'
import type { Lang } from './types'

const DEFAULT_BILL: Record<Lang, string> = {
  en: 'Thank you for choosing {studio}!\nBill {number}: {total}{balance_line}\nView your bill: {link}',
  ta: '{studio}-ஐத் தேர்ந்தெடுத்தமைக்கு நன்றி!\nபில் {number}: {total}{balance_line}\nஉங்கள் பில்: {link}',
}

const BALANCE_LINE: Record<Lang, string> = {
  en: '\nBalance to pay: {balance}',
  ta: '\nசெலுத்த வேண்டிய நிலுவை: {balance}',
}

export type WhatsappTemplates = Partial<Record<'bill_en' | 'bill_ta', string>>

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

export const DEFAULT_TEMPLATES = DEFAULT_BILL
