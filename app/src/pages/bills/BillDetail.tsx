import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { PrintedDocument } from '../../components/PrintedDocument'
import { Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { shareUrl, type SharedBill } from '../../lib/document'
import { supabase } from '../../lib/supabase'
import { billMessage, whatsappUrl, type WhatsappTemplates } from '../../lib/whatsapp'

export function BillDetail() {
  const { t } = useI18n()
  const { id = '' } = useParams()
  const location = useLocation()
  const justCreated = (location.state as { justCreated?: boolean } | null)?.justCreated
  const [doc, setDoc] = useState<SharedBill | null>(null)
  const [token, setToken] = useState('')
  const [templates, setTemplates] = useState<WhatsappTemplates>({})
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const { data: bill, error: e1 } = await supabase.from('bills').select('share_token').eq('id', id).single()
      if (e1 || !bill) return alive && setError(t('errorGeneric', { message: e1?.message ?? 'not found' }))
      const [{ data: d }, { data: s }] = await Promise.all([
        supabase.rpc('get_shared_document', { token: bill.share_token }),
        supabase.from('studio_settings').select('whatsapp_templates').single(),
      ])
      if (!alive) return
      setToken(bill.share_token)
      setDoc(d as SharedBill)
      setTemplates((s?.whatsapp_templates ?? {}) as WhatsappTemplates)
    })()
    return () => { alive = false }
  }, [id, t])

  if (error) return <Notice kind="error">{error}</Notice>
  if (!doc) return <p className="text-slate-500">{t('loading')}</p>

  const link = shareUrl(token)
  const message = billMessage({
    lang: doc.language, templates, studio: doc.studio.name, number: doc.number,
    total: doc.totals.total, balance: doc.totals.balance, link,
  })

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

      {justCreated && <div className="no-print"><Notice kind="success">{t('billSaved', { number: doc.number })}</Notice></div>}

      <div className="no-print flex flex-wrap gap-2">
        <button className="btn-secondary" onClick={() => window.print()}>{t('print')}</button>
        <a className="btn-secondary" href={whatsappUrl(doc.customer?.phone, message)} target="_blank" rel="noopener noreferrer">{t('sendWhatsApp')}</a>
        <button className="btn-secondary" onClick={copy}>{copied ? t('linkCopied') : t('copyLink')}</button>
      </div>

      <div className="card p-5 sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <PrintedDocument doc={doc} />
      </div>
    </div>
  )
}
