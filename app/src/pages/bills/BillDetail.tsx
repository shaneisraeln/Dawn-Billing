import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { PaymentForm, type PaymentInput } from '../../components/PaymentForm'
import { paymentError } from '../../lib/paymentErrors'
import { PrintedDocument } from '../../components/PrintedDocument'
import { Badge, Field, Modal, Money, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { BILL_STATUS, formatDate, shareUrl, type SharedBill } from '../../lib/document'
import { formatRupees } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { nameOf } from '../../lib/types'
import { billMessage, whatsappUrl, type WhatsappTemplates } from '../../lib/whatsapp'

type BillRow = {
  share_token: string
  cancelled: boolean
  cancelled_at: string | null
  cancel_reason: string | null
  quotation_id: string | null
  quotation: { number: string } | null
}

type PaymentRow = {
  id: string
  date: string
  amount: number
  note: string | null
  cancelled: boolean
  cancel_reason: string | null
  method: { name_en: string; name_ta: string } | null
}

export function BillDetail() {
  const { t, lang } = useI18n()
  const { id = '' } = useParams()
  const location = useLocation()
  const state = location.state as { justCreated?: boolean; bookingCreated?: boolean } | null
  const [doc, setDoc] = useState<SharedBill | null>(null)
  const [bill, setBill] = useState<BillRow | null>(null)
  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [templates, setTemplates] = useState<WhatsappTemplates>({})
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [paying, setPaying] = useState(false)
  const [payError, setPayError] = useState<string | null>(null)
  const [justPaid, setJustPaid] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<{ kind: 'payment'; payment: PaymentRow } | { kind: 'bill' } | null>(null)
  const [reason, setReason] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data: b, error: e1 } = await supabase.from('bills')
      .select('share_token, cancelled, cancelled_at, cancel_reason, quotation_id, quotation:quotations!bills_quotation_fk(number)')
      .eq('id', id).single()
    if (e1 || !b) return setError(t('errorGeneric', { message: e1?.message ?? 'not found' }))
    const [{ data: d }, { data: s }, { data: p }] = await Promise.all([
      supabase.rpc('get_shared_document', { token: b.share_token }),
      supabase.from('studio_settings').select('whatsapp_templates').single(),
      supabase.from('payments').select('id, date, amount, note, cancelled, cancel_reason, method:payment_methods(name_en, name_ta)')
        .eq('bill_id', id).order('date').order('created_at'),
    ])
    setBill(b as unknown as BillRow)
    setDoc(d as SharedBill)
    setTemplates((s?.whatsapp_templates ?? {}) as WhatsappTemplates)
    setPayments((p ?? []) as unknown as PaymentRow[])
  }, [id, t])

  useEffect(() => { load() }, [load])

  if (error) return <Notice kind="error">{error}</Notice>
  if (!doc || !bill) return <p className="text-slate-500">{t('loading')}</p>

  const link = shareUrl(bill.share_token)
  const message = billMessage({
    lang: doc.language, templates, studio: doc.studio.name, number: doc.number,
    total: doc.totals.total, balance: doc.totals.balance, link,
  })
  const wa = whatsappUrl(doc.customer?.phone, message)
  const status = doc.totals.status
  const canPay = !bill.cancelled && doc.totals.balance > 0
  const activePayments = payments.filter((p) => !p.cancelled)

  async function addPayment(p: PaymentInput) {
    setBusy(true)
    setPayError(null)
    const { error: err } = await supabase.rpc('add_payment', { p_bill: id, p_amount: p.amount, p_method: p.method, p_date: p.date, p_note: p.note })
    setBusy(false)
    if (err) return setPayError(paymentError(err.message, t))
    setPaying(false)
    setJustPaid(p.amount)
    load()
  }

  async function runConfirm() {
    if (!confirm) return
    setBusy(true)
    setActionError(null)
    const { error: err } = confirm.kind === 'payment'
      ? await supabase.rpc('cancel_payment', { p_payment: confirm.payment.id, p_reason: reason })
      : await supabase.rpc('cancel_bill', { p_bill: id, p_reason: reason })
    setBusy(false)
    if (err) return setActionError(err.message.includes('has_payments') ? t('cancelBillHasPayments') : t('errorGeneric', { message: err.message }))
    setConfirm(null)
    setReason('')
    setJustPaid(null)
    load()
  }

  async function copy() {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link to="/bills" className="text-sm text-brand-600 hover:underline">← {t('backToBills')}</Link>
        <Link to="/bills/new" className="btn-primary">+ {t('newBill')}</Link>
      </div>

      <div className="no-print space-y-2">
        {state?.justCreated && <Notice kind="success">{t('billSaved', { number: doc.number })}</Notice>}
        {state?.bookingCreated && <Notice kind="success">{t('bookingCreated', { number: doc.number })}</Notice>}
        {justPaid !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-green-50 p-3 text-sm text-green-900">
            <span>{t('paymentSaved', { amount: formatRupees(justPaid) })}</span>
            <a className="btn-secondary" href={wa} target="_blank" rel="noopener noreferrer">{t('sendReceipt')}</a>
          </div>
        )}
        {bill.cancelled && (
          <Notice kind="error">
            {t('billCancelledOn', { date: bill.cancelled_at ? formatDate(bill.cancelled_at.slice(0, 10), lang) : '' })}
            {bill.cancel_reason && ` — ${bill.cancel_reason}`}
          </Notice>
        )}
      </div>

      <div className="no-print flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold">{doc.number}</h1>
        <Badge tone={BILL_STATUS[status].tone}>{t(BILL_STATUS[status].label)}</Badge>
        {bill.quotation_id && bill.quotation && (
          <span className="text-sm text-slate-600">
            {t('fromQuotation')} <Link to={`/quotations/${bill.quotation_id}`} className="font-medium text-brand-700 hover:underline">{bill.quotation.number}</Link>
          </span>
        )}
      </div>

      <div className="no-print flex flex-wrap gap-2">
        {canPay && <button className="btn-primary" onClick={() => { setPaying(true); setPayError(null) }}>+ {t('addPayment')}</button>}
        <button className="btn-secondary" onClick={() => window.print()}>{t('print')}</button>
        <a className="btn-secondary" href={wa} target="_blank" rel="noopener noreferrer">{t('sendWhatsApp')}</a>
        <button className="btn-secondary" onClick={copy}>{copied ? t('linkCopied') : t('copyLink')}</button>
      </div>

      {/* Payments, including cancelled ones (history stays) */}
      <section className="no-print card">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">{t('payments')}</h2>
          <div className="text-sm text-slate-600">
            {t('paid')} <Money paise={doc.totals.paid} className="font-semibold text-slate-900" />
            {!bill.cancelled && doc.totals.balance > 0 && <> · {t('balance')} <Money paise={doc.totals.balance} className="font-semibold text-amber-800" /></>}
          </div>
        </div>
        {payments.length === 0 && <p className="px-4 py-4 text-sm text-slate-500">{t('noPayments')}</p>}
        <ul className="divide-y divide-slate-100">
          {payments.map((p) => (
            <li key={p.id} className={`flex flex-wrap items-center gap-3 px-4 py-2 text-sm ${p.cancelled ? 'text-slate-400' : ''}`}>
              <span className="w-28 whitespace-nowrap">{formatDate(p.date, lang)}</span>
              <span className="w-32">{p.method ? nameOf(p.method, lang) : ''}</span>
              <span className="min-w-0 flex-1">
                {p.note && <span className={p.cancelled ? 'line-through' : ''}>{p.note}</span>}
                {p.cancelled && <span className="ml-2"><Badge tone="grey">{t('cancelled')}</Badge>{p.cancel_reason && ` ${p.cancel_reason}`}</span>}
              </span>
              <Money paise={p.amount} className={`font-semibold ${p.cancelled ? 'line-through' : ''}`} />
              {!p.cancelled && !bill.cancelled && (
                <button className="text-xs text-red-700 hover:underline" onClick={() => { setConfirm({ kind: 'payment', payment: p }); setActionError(null) }}>{t('cancelPayment')}</button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="card p-5 sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <PrintedDocument doc={doc} />
      </div>

      {!bill.cancelled && (
        <div className="no-print flex justify-end">
          <button className="btn border border-red-300 bg-white text-red-700 hover:bg-red-50" onClick={() => { setConfirm({ kind: 'bill' }); setActionError(null) }}>
            {t('cancelBill')}
          </button>
        </div>
      )}

      {paying && (
        <PaymentForm title={`${t('addPayment')} · ${doc.number}`} maxAmount={doc.totals.balance} defaultAmount={doc.totals.balance}
          submitLabel={t('savePayment')} busy={busy} error={payError} onSubmit={addPayment} onClose={() => setPaying(false)} />
      )}

      {confirm && (
        <Modal title={confirm.kind === 'payment' ? t('cancelPayment') : t('cancelBill')} onClose={() => setConfirm(null)}
          footer={<>
            <button className="btn-secondary" onClick={() => setConfirm(null)}>{t('keep')}</button>
            <button className="btn bg-red-700 text-white hover:bg-red-800" disabled={busy || (confirm.kind === 'bill' && activePayments.length > 0)} onClick={runConfirm}>
              {busy ? t('saving') : confirm.kind === 'payment' ? t('cancelPayment') : t('cancelBill')}
            </button>
          </>}>
          <p className="text-sm">
            {confirm.kind === 'payment'
              ? t('cancelPaymentConfirm', { amount: formatRupees(confirm.payment.amount) })
              : t('cancelBillConfirm', { number: doc.number })}
          </p>
          {confirm.kind === 'bill' && activePayments.length > 0 && <Notice kind="error">{t('cancelBillHasPayments')}</Notice>}
          {confirm.kind === 'bill' && activePayments.length === 0 && bill.quotation_id && <Notice kind="info">{t('cancelBillBooking')}</Notice>}
          {!(confirm.kind === 'bill' && activePayments.length > 0) && (
            <Field label={t('cancelReason')} optional>{(fid) => <input id={fid} className="input" value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          )}
          {actionError && <Notice kind="error">{actionError}</Notice>}
        </Modal>
      )}
    </div>
  )
}
