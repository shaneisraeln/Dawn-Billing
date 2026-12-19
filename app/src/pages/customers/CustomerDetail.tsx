import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Money, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { BILL_STATUS, formatDate, QUOTATION_STATUS, type BillStatus, type QuotationStatus } from '../../lib/document'
import { formatRupees } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { CustomerForm } from './CustomerForm'
import type { CustomerRow } from './CustomersList'

type BillRow = { id: string; number: string; kind: 'counter' | 'booking'; date: string; total: number; balance: number; status: BillStatus }
type QuoteRow = { id: string; number: string; date: string; total: number; status: QuotationStatus; first_event_date: string | null }

export function CustomerDetail() {
  const { t, lang } = useI18n()
  const { id = '' } = useParams()
  const [c, setC] = useState<CustomerRow | null>(null)
  const [bills, setBills] = useState<BillRow[]>([])
  const [quotes, setQuotes] = useState<QuoteRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)

  const load = useCallback(async () => {
    const [cr, br, qr] = await Promise.all([
      supabase.from('customer_list').select('*').eq('id', id).single(),
      supabase.from('bill_list').select('id, number, kind, date, total, balance, status').eq('customer_id', id).order('created_at', { ascending: false }),
      supabase.from('quotation_list').select('id, number, date, total, status, first_event_date').eq('customer_id', id).order('created_at', { ascending: false }),
    ])
    if (cr.error) return setError(t('errorGeneric', { message: cr.error.message }))
    setC(cr.data as CustomerRow)
    setBills((br.data ?? []) as BillRow[])
    setQuotes((qr.data ?? []) as QuoteRow[])
  }, [id, t])

  useEffect(() => { load() }, [load])

  if (error) return <Notice kind="error">{error}</Notice>
  if (!c) return <p className="text-slate-500">{t('loading')}</p>

  const prefill = new URLSearchParams({ name: c.name, ...(c.phone ? { phone: c.phone } : {}) }).toString()

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link to="/customers" className="text-sm text-brand-600 hover:underline">← {t('backToCustomers')}</Link>
      {saved && <Notice kind="success">{t('customerSaved')}</Notice>}

      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold">{c.name}</h1>
            {c.phone && <div className="text-slate-700">{c.phone}</div>}
            {c.address && <div className="whitespace-pre-line text-sm text-slate-600">{c.address}</div>}
            {c.notes && <div className="mt-1 whitespace-pre-line text-sm text-slate-500">{c.notes}</div>}
            <div className="mt-1 text-xs text-slate-400">{t('customerSince', { date: formatDate(c.created_at.slice(0, 10), lang) })}</div>
          </div>
          <button className="btn-secondary" onClick={() => { setEditing(true); setSaved(false) }}>{t('edit')}</button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to={`/bills/new?${prefill}`} className="btn-primary">+ {t('newBill')}</Link>
          <Link to={`/quotations/new?${prefill}`} className="btn-primary">+ {t('newQuotation')}</Link>
          {c.phone && <a href={`tel:+91${c.phone}`} className="btn-secondary">{t('call')}</a>}
          {c.phone && <a href={`https://wa.me/91${c.phone}`} target="_blank" rel="noopener noreferrer" className="btn-secondary">{t('openWhatsApp')}</a>}
        </div>
      </section>

      <div className="grid grid-cols-3 gap-3">
        <div className="card p-3 sm:p-4"><div className="text-sm text-slate-500">{t('billed')}</div><Money paise={c.total_billed} className="mt-1 block text-lg font-bold sm:text-2xl" /></div>
        <div className="card p-3 sm:p-4"><div className="text-sm text-slate-500">{t('paid')}</div><Money paise={c.total_paid} className="mt-1 block text-lg font-bold sm:text-2xl" /></div>
        <div className="card p-3 sm:p-4"><div className="text-sm text-slate-500">{t('owes')}</div><Money paise={c.balance} className={`mt-1 block text-lg font-bold sm:text-2xl ${c.balance > 0 ? 'text-amber-800' : ''}`} /></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="border-b border-slate-200 px-4 py-3 font-semibold">{t('bills')} ({bills.length})</h2>
          {bills.length === 0 && <p className="px-4 py-6 text-sm text-slate-500">{t('nothingYet')}</p>}
          <div className="divide-y divide-slate-100">
            {bills.map((b) => (
              <Link key={b.id} to={`/bills/${b.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-slate-50">
                <div>
                  <div className="text-sm font-medium">{b.number} <span className="font-normal text-slate-500">· {b.kind === 'counter' ? t('kindCounterShort') : t('kindBookingShort')}</span></div>
                  <div className="text-xs text-slate-500">{formatDate(b.date, lang)}</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Money paise={b.total} className="text-sm font-semibold" />
                  <div className="flex items-center gap-1">
                    {b.balance > 0 && b.status !== 'cancelled' && <span className="text-xs text-amber-800">{t('dueAmount', { amount: formatRupees(b.balance) })}</span>}
                    <Badge tone={BILL_STATUS[b.status].tone}>{t(BILL_STATUS[b.status].label)}</Badge>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="card">
          <h2 className="border-b border-slate-200 px-4 py-3 font-semibold">{t('quotations')} ({quotes.length})</h2>
          {quotes.length === 0 && <p className="px-4 py-6 text-sm text-slate-500">{t('nothingYet')}</p>}
          <div className="divide-y divide-slate-100">
            {quotes.map((q) => (
              <Link key={q.id} to={`/quotations/${q.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-slate-50">
                <div>
                  <div className="text-sm font-medium">{q.number}</div>
                  <div className="text-xs text-slate-500">{q.first_event_date ? `${t('firstEvent')}: ${formatDate(q.first_event_date, lang)}` : formatDate(q.date, lang)}</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Money paise={q.total} className="text-sm font-semibold" />
                  <Badge tone={QUOTATION_STATUS[q.status].tone}>{t(QUOTATION_STATUS[q.status].label)}</Badge>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {editing && (
        <CustomerForm initial={{ id: c.id, name: c.name, phone: c.phone, address: c.address, notes: c.notes }}
          onClose={() => setEditing(false)} onSaved={() => { setEditing(false); setSaved(true); load() }} />
      )}
    </div>
  )
}
