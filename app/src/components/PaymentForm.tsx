import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { formatRupees } from '../lib/money'
import { supabase } from '../lib/supabase'
import { nameOf, type PaymentMethod, type StudioSettings } from '../lib/types'
import { useRows } from '../lib/useRows'
import { Field, Modal, MoneyInput, Notice } from './ui'
import { UpiQr } from './UpiQr'

export type PaymentInput = { amount: number; method: string; date: string; note: string }

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Amount, method, date and note for one payment. Used for the advance when a
 * customer agrees and for every later payment. Shows a UPI QR when a
 * UPI-type method is chosen, so the customer can scan before it is saved.
 */
export function PaymentForm({ title, intro, maxAmount, defaultAmount, allowZero, submitLabel, busy, error, onSubmit, onClose }: {
  title: string
  intro?: string
  maxAmount: number
  defaultAmount: number
  allowZero?: boolean
  submitLabel: string
  busy: boolean
  error: string | null
  onSubmit: (p: PaymentInput) => void
  onClose: () => void
}) {
  const { t, lang } = useI18n()
  const methods = useRows<PaymentMethod>('payment_methods')
  const [settings, setSettings] = useState<StudioSettings | null>(null)
  const [amount, setAmount] = useState(defaultAmount)
  const [amountOk, setAmountOk] = useState(true)
  const [method, setMethod] = useState('cash')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')

  useEffect(() => {
    supabase.from('studio_settings').select('*').single().then(({ data }) => setSettings(data as StudioSettings))
  }, [])

  const active = methods.rows.filter((m) => m.active)
  const chosen = active.find((m) => m.code === method)
  const tooMuch = amount > maxAmount
  const valid = amountOk && !tooMuch && (allowZero ? amount >= 0 : amount > 0) && (amount === 0 || !!chosen) && date <= today()
  const showQr = !!chosen?.shows_upi_qr && amount > 0 && !!settings?.upi_id

  return (
    <Modal title={title} onClose={onClose}
      footer={<>
        <button className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
        <button className="btn-primary" disabled={busy || !valid} onClick={() => onSubmit({ amount, method, date, note })}>
          {busy ? t('saving') : showQr ? t('paymentReceived') : submitLabel}
        </button>
      </>}>
      {intro && <p className="text-sm text-slate-600">{intro}</p>}
      <Field label={allowZero ? t('advance') : t('paymentAmount')} help={allowZero ? t('advanceHelp') : undefined}
        error={tooMuch ? t('errBadAmount') : null}>
        {(id) => <MoneyInput id={id} value={amount} onChange={setAmount} onValidChange={setAmountOk} />}
      </Field>
      {amount > 0 && amount <= maxAmount && (
        <p className="-mt-2 text-sm text-slate-600">{t('balanceAfter', { amount: formatRupees(maxAmount - amount) })}</p>
      )}
      {amount > 0 && (
        <>
          <div>
            <span className="label">{t('paymentMethod')}</span>
            <div className="flex flex-wrap gap-2">
              {active.map((m) => (
                <button key={m.code} type="button" onClick={() => setMethod(m.code)} aria-pressed={method === m.code}
                  className={`min-h-11 rounded-md border px-4 text-sm font-medium ${method === m.code ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
                  {nameOf(m, lang)}
                </button>
              ))}
            </div>
          </div>
          {showQr && settings && (
            <div className="flex flex-col items-center gap-2 rounded-lg bg-slate-50 p-3 text-center">
              <UpiQr upiId={settings.upi_id} name={settings.name} amountPaise={amount} size={200} className="rounded border border-slate-200 bg-white" />
              <div className="text-xl font-bold tabular-nums">{formatRupees(amount)}</div>
              <p className="text-xs text-slate-600">{t('upiCheckHint')}</p>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('paymentDate')} error={date > today() ? t('errFutureDate') : null}>
              {(id) => <input id={id} type="date" max={today()} className="input" value={date} onChange={(e) => setDate(e.target.value)} />}
            </Field>
            <Field label={t('paymentNote')} optional>
              {(id) => <input id={id} className="input" value={note} onChange={(e) => setNote(e.target.value)} />}
            </Field>
          </div>
        </>
      )}
      {error && <Notice kind="error">{error}</Notice>}
    </Modal>
  )
}
