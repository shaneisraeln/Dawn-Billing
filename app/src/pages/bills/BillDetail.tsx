import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { PrintedDocument } from '../../components/PrintedDocument'
import { Badge, Field, Modal, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { formatDate, shareUrl, type SharedBill } from '../../lib/document'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import { composeEmail, MAIL_APP_NAMES } from '../../lib/mail'
import { billMessage, emailSubject, whatsappUrl, type WhatsappTemplates } from '../../lib/whatsapp'

type BillRow = {
  share_token: string
  cancelled: boolean
  cancelled_at: string | null
  cancel_reason: string | null
  description: string | null
  quotation_id: string | null
  quotation: { number: string } | null
}

export function BillDetail() {
  const { t, lang } = useI18n()
  const { session } = useAuth()
  const { id = '' } = useParams()
  const location = useLocation()
  const state = location.state as { justCreated?: boolean; bookingCreated?: boolean } | null
  const [doc, setDoc] = useState<SharedBill | null>(null)
  const [bill, setBill] = useState<BillRow | null>(null)
  const [templates, setTemplates] = useState<WhatsappTemplates>({})
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [desc, setDesc] = useState<string | null>(null) // null = not editing
  const [descSaved, setDescSaved] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data: b, error: e1 } = await supabase.from('bills')
      .select('share_token, cancelled, cancelled_at, cancel_reason, description, quotation_id, quotation:quotations!bills_quotation_fk(number)')
      .eq('id', id).single()
    if (e1 || !b) return setError(t('errorGeneric', { message: e1?.message ?? 'not found' }))
    const [{ data: d }, { data: s }] = await Promise.all([
      supabase.rpc('get_shared_document', { token: b.share_token }),
      supabase.from('studio_settings').select('whatsapp_templates').single(),
    ])
    setBill(b as unknown as BillRow)
    setDoc(d as SharedBill)
    setTemplates((s?.whatsapp_templates ?? {}) as WhatsappTemplates)
  }, [id, t])

  useEffect(() => { load() }, [load])

  if (error) return <Notice kind="error">{error}</Notice>
  if (!doc || !bill) return <p className="text-slate-500">{t('loading')}</p>

  const link = shareUrl(bill.share_token)
  const message = billMessage({
    lang: doc.language, templates, studio: doc.studio.name, number: doc.number,
    total: doc.totals.total, balance: 0, link,
  })
  const subject = emailSubject('bill', doc.language, doc.studio.name, doc.number)
  const mail = composeEmail({ to: doc.customer?.email, subject, body: message, from: session?.user.email })

  async function saveDescription() {
    setBusy(true)
    const { error: err } = await supabase.from('bills').update({ description: desc?.trim() || null }).eq('id', id)
    setBusy(false)
    if (err) return setActionError(t('errorGeneric', { message: err.message }))
    setDesc(null)
    setDescSaved(true)
    load()
  }

  async function cancelBill() {
    setBusy(true)
    setActionError(null)
    const { error: err } = await supabase.rpc('cancel_bill', { p_bill: id, p_reason: reason })
    setBusy(false)
    if (err) return setActionError(t('errorGeneric', { message: err.message }))
    setCancelling(false)
    setReason('')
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
        {state?.bookingCreated && <Notice kind="success">{t('billSaved', { number: doc.number })}</Notice>}
        {bill.cancelled && (
          <Notice kind="error">
            {t('billCancelledOn', { date: bill.cancelled_at ? formatDate(bill.cancelled_at.slice(0, 10), lang) : '' })}
            {bill.cancel_reason && ` — ${bill.cancel_reason}`}
          </Notice>
        )}
      </div>

      <div className="no-print flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold">{doc.number}</h1>
        {bill.cancelled && <Badge tone="grey">{t('statusCancelled')}</Badge>}
        {bill.quotation_id && bill.quotation && (
          <span className="text-sm text-slate-600">
            {t('fromQuotation')} <Link to={`/quotations/${bill.quotation_id}`} className="font-medium text-brand-700 hover:underline">{bill.quotation.number}</Link>
          </span>
        )}
      </div>

      <div className="no-print flex flex-wrap gap-2">
        <a className="btn bg-green-600 text-white hover:bg-green-700" href={whatsappUrl(doc.customer?.phone, message)} target="_blank" rel="noopener noreferrer">{t('sendWhatsApp')}</a>
        <a className="btn-primary" href={mail.url} {...(mail.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          title={t('sendEmailFrom', { app: MAIL_APP_NAMES[mail.app], email: session?.user.email ?? '' })}>{t('sendEmail')}</a>
        <button className="btn-secondary" onClick={() => window.print()}>{t('print')}</button>
        <button className="btn-secondary" onClick={copy}>{copied ? t('linkCopied') : t('copyLink')}</button>
      </div>

      {/* Description: what this bill is for (printed on the bill) */}
      <section className="no-print card p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-semibold">{t('billDescription')}</h2>
          {desc === null && !bill.cancelled && (
            <button className="btn-secondary min-h-9 px-3" onClick={() => { setDesc(bill.description ?? ''); setDescSaved(false) }}>{t('edit')}</button>
          )}
        </div>
        {desc === null ? (
          <p className={`whitespace-pre-line text-sm ${bill.description ? '' : 'text-slate-500'}`}>{bill.description || t('noDescription')}</p>
        ) : (
          <div className="space-y-2">
            <Field label={t('billDescription')} help={t('billDescriptionHelp')}>
              {(fid) => <textarea id={fid} rows={3} autoFocus className="input py-2" value={desc} onChange={(e) => setDesc(e.target.value)} />}
            </Field>
            <div className="flex gap-2">
              <button className="btn-primary" disabled={busy} onClick={saveDescription}>{busy ? t('saving') : t('saveDescription')}</button>
              <button className="btn-secondary" onClick={() => setDesc(null)}>{t('cancel')}</button>
            </div>
          </div>
        )}
        {descSaved && <p className="mt-2 text-sm text-green-800">{t('saved')}</p>}
      </section>

      <div className="card p-5 sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <PrintedDocument doc={doc} />
      </div>

      {!bill.cancelled && (
        <div className="no-print flex justify-end">
          <button className="btn border border-red-300 bg-white text-red-700 hover:bg-red-50" onClick={() => { setCancelling(true); setActionError(null) }}>
            {t('cancelBill')}
          </button>
        </div>
      )}

      {cancelling && (
        <Modal title={t('cancelBill')} onClose={() => setCancelling(false)}
          footer={<>
            <button className="btn-secondary" onClick={() => setCancelling(false)}>{t('keep')}</button>
            <button className="btn bg-red-700 text-white hover:bg-red-800" disabled={busy} onClick={cancelBill}>{busy ? t('saving') : t('cancelBill')}</button>
          </>}>
          <p className="text-sm">{t('cancelBillConfirm', { number: doc.number })}</p>
          {bill.quotation_id && <Notice kind="info">{t('cancelBillBooking')}</Notice>}
          <Field label={t('cancelReason')} optional>{(fid) => <input id={fid} className="input" value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
          {actionError && <Notice kind="error">{actionError}</Notice>}
        </Modal>
      )}
    </div>
  )
}
