import type { StringKey } from '../i18n/strings'

// Database error codes from payment functions, mapped to labels.
export const PAYMENT_ERRORS: Record<string, StringKey> = {
  bad_amount: 'errBadAmount',
  bad_method: 'errBadMethod',
  future_date: 'errFutureDate',
  bill_cancelled: 'errBillCancelled',
  locked: 'errLocked',
}

export function paymentError(message: string, t: (k: StringKey, v?: Record<string, string>) => string) {
  const code = Object.keys(PAYMENT_ERRORS).find((c) => message.includes(c))
  return code ? t(PAYMENT_ERRORS[code]) : t('errorGeneric', { message })
}
