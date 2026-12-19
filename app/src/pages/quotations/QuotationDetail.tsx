import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { PaymentForm, type PaymentInput } from '../../components/PaymentForm'
import { paymentError } from '../../lib/paymentErrors'
import { PrintedDocument } from '../../components/PrintedDocument'
import { Badge, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { formatDate, QUOTATION_STATUS, shareUrl, type QuotationStatus, type SharedQuotation } from '../../lib/document'
import { supabase } from '../../lib/supabase'
import { quotationMessage, whatsappUrl, type WhatsappTemplates } from '../../lib/whatsapp'

export function QuotationDetail() {
  const { t } = useI18n()
  const { id = '' } = useParams()
  const location = useLocation()
  const justSaved = (location.state as { justSaved?: boolean } | null)?.justSaved
  const [doc, setDoc] = useState<SharedQuotation | null>(null)
  const [token, setToken] = useState('')
  const [rawStatus, setRawStatus] = useState<QuotationStatus>('draft')
  const [templates, setTemplates] = useState<WhatsappTemplates>({})
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [billId, setBillId] = useState<string | null>(null)
  const [bookingNo, setBookingNo] = useState<string | null>(null)
  const [agreeing, setAgreeing] = useState(false)
  const [agreeError, setAgreeError] = useState<string | null>(null)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    const { data: q, error: e1 } = await supabase.from('quotations').select('share_token, status, bill_id, booking:bills!quotations_bill_id_fkey(number)').eq('id', id).single()
    if (e1 || !q) return setError(t('errorGeneric', { message: e1?.message ?? 'not found' }))
    const [{ data: d }, { data: s }] = await Promise.all([
      supabase.rpc('get_shared_document', { token: q.share_token }),
      supabase.from('studio_settings').select('whatsapp_templates').single(),
    ])
    setToken(q.share_token)
    setRawStatus(q.status)
    setBillId(q.bill_id)
    setBookingNo((q.booking as unknown as { number: string } | null)?.number ?? null)
    setDoc(d as SharedQuotation)
    setTemplates((s?.whatsapp_templates ?? {}) as WhatsappTemplates)
  }, [id, t])

  useEffect(() => { load() }, [load])

  async function setStatus(status: 'draft' | 'sent' | 'declined') {
    setBusy(true)
    const { error: err } = await supabase.rpc('set_quotation_status', { p_id: id, p_status: status })
    setBusy(false)
    if (err) return setError(t('errorGeneric', { message: err.message }))
    load()
  }

  if (error) return <Notice kind="error">{error}</Notice>
  if (!doc) return <p className="text-slate-500">{t('loading')}</p>

  const link = shareUrl(token)
  const status = doc.status as QuotationStatus
  const locked = rawStatus === 'accepted' || rawStatus === 'declined'
  const message = quotationMessage({
    lang: doc.language, templates, customer: doc.customer?.name ?? '', studio: doc.studio.name, number: doc.number,
    total: doc.totals.total, validUntil: doc.valid_until ? formatDate(doc.valid_until, doc.language) : null, link,
  })

  async function agree(p: PaymentInput) {
    setBusy(true)
    setAgreeError(null)
    const { data, error: err } = await supabase.rpc('accept_quotation', {
      p_id: id,
      p_advance: p.amount > 0 ? { amount: p.amount, method: p.method, date: p.date, note: p.note } : null,
    })
    setBusy(false)
    if (err) return setAgreeError(paymentError(err.message, t))
    navigate(`/bills/${(data as { id: string }).id}`, { state: { bookingCreated: true } })
  }

  async function copy() {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link to="/quotations" className="text-sm text-brand-600 hover:underline">← {t('backToQuotations')}</Link>
        <Link to="/quotations/new" className="btn-primary">+ {t('newQuotation')}</Link>
      </div>

      {justSaved && <div className="no-print"><Notice kind="success">{t('quotationSaved', { number: doc.number })}</Notice></div>}

      <div className="no-print flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold">{doc.number}</h1>
        <Badge tone={QUOTATION_STATUS[status].tone}>{t(QUOTATION_STATUS[status].label)}</Badge>
      </div>

      <div className="no-print flex flex-wrap gap-2">
        <a className="btn-primary" href={whatsappUrl(doc.customer?.phone, message)} target="_blank" rel="noopener noreferrer"
          onClick={() => { if (rawStatus === 'draft') setStatus('sent') }}>
          {t('sendWhatsApp')}
        </a>
        <button className="btn-secondary" onClick={() => window.print()}>{t('print')}</button>
        <button className="btn-secondary" onClick={copy}>{copied ? t('linkCopied') : t('copyLink')}</button>
        {!locked && <Link className="btn-secondary" to={`/quotations/${id}/edit`}>{t('edit')}</Link>}
        {rawStatus === 'draft' && <button className="btn-secondary" disabled={busy} onClick={() => setStatus('sent')}>{t('markSent')}</button>}
        {!locked && (
          <button className="btn border border-amber-300 bg-white text-amber-800 hover:bg-amber-50" disabled={busy}
            onClick={() => window.confirm(t('confirmDecline')) && setStatus('declined')}>{t('markDeclined')}</button>
        )}
        {rawStatus === 'declined' && <button className="btn-secondary" disabled={busy} onClick={() => setStatus('sent')}>{t('reopen')}</button>}
        {!locked && <button className="btn border border-green-600 bg-green-600 text-white hover:bg-green-700" disabled={busy} onClick={() => setAgreeing(true)}>{t('customerAgreed')}</button>}
      </div>

      {rawStatus === 'accepted' && billId && (
        <div className="no-print">
          <Notice kind="success">
            {t('bookingBill')}: <Link to={`/bills/${billId}`} className="font-semibold underline">{bookingNo ?? t('bookingBill')}</Link>
          </Notice>
        </div>
      )}

      {agreeing && (
        <PaymentForm title={t('customerAgreedTitle')} intro={t('customerAgreedHelp')} allowZero
          maxAmount={doc.totals.total} defaultAmount={0} submitLabel={t('createBooking')}
          busy={busy} error={agreeError} onSubmit={agree} onClose={() => { setAgreeing(false); setAgreeError(null) }} />
      )}

      <div className="card p-5 sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <PrintedDocument doc={doc} />
      </div>
    </div>
  )
}
