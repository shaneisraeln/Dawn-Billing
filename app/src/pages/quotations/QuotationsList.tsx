import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Money, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { formatDate, QUOTATION_STATUS, type QuotationStatus } from '../../lib/document'
import { supabase } from '../../lib/supabase'

type Row = {
  id: string
  number: string
  date: string
  customer_name: string
  customer_phone: string | null
  total: number
  status: QuotationStatus
  first_event_date: string | null
  event_count: number
}

const PAGE = 50

export function QuotationsList() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const [rows, setRows] = useState<Row[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | QuotationStatus>('all')
  const [limit, setLimit] = useState(PAGE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const timer = setTimeout(async () => {
      let q = supabase.from('quotation_list').select('*').order('created_at', { ascending: false }).limit(limit + 1)
      if (status !== 'all') q = q.eq('status', status)
      const s = search.trim().replace(/[%,()]/g, '')
      if (s) q = q.or(`number.ilike.%${s}%,customer_name.ilike.%${s}%,customer_phone.ilike.%${s}%`)
      const { data, error: err } = await q
      if (!alive) return
      setError(err ? err.message : null)
      setRows((data ?? []) as Row[])
      setLoading(false)
    }, 200)
    return () => { alive = false; clearTimeout(timer) }
  }, [search, status, limit])

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('navQuotations')}</h1>
        <Link to="/quotations/new" className="btn-primary">+ {t('newQuotation')}</Link>
      </div>
      <div className="flex flex-wrap gap-3">
        <input aria-label={t('search')} placeholder={`${t('search')}: ${t('quotationNo')}, ${t('customer')}, ${t('phone')}`} className="input max-w-sm flex-1"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label={t('status')} className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">{t('all')}</option>
          {(Object.keys(QUOTATION_STATUS) as QuotationStatus[]).map((s) => <option key={s} value={s}>{t(QUOTATION_STATUS[s].label)}</option>)}
        </select>
      </div>
      {error && <Notice kind="error">{t('errorGeneric', { message: error })}</Notice>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">{t('quotationNo')}</th>
              <th className="px-4 py-3 font-medium">{t('customer')}</th>
              <th className="hidden px-4 py-3 font-medium sm:table-cell">{t('firstEvent')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('total')}</th>
              <th className="hidden px-4 py-3 font-medium sm:table-cell">{t('status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, limit).map((r) => (
              <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/quotations/${r.id}`)}>
                <td className="whitespace-nowrap px-4 py-3">
                  <Link to={`/quotations/${r.id}`} className="font-semibold text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>{r.number}</Link>
                  <div className="text-xs text-slate-500">{formatDate(r.date, lang)}</div>
                </td>
                <td className="px-4 py-3">
                  <div>{r.customer_name}</div>
                  {r.customer_phone && <div className="text-xs text-slate-500">{r.customer_phone}</div>}
                </td>
                <td className="hidden whitespace-nowrap px-4 py-3 sm:table-cell">
                  {r.first_event_date ? formatDate(r.first_event_date, lang) : '—'}
                  {r.event_count > 1 && <span className="text-xs text-slate-500"> (+{r.event_count - 1})</span>}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-medium"><Money paise={r.total} />
                  <div className="mt-1 sm:hidden"><Badge tone={QUOTATION_STATUS[r.status].tone}>{t(QUOTATION_STATUS[r.status].label)}</Badge></div>
                </td>
                <td className="hidden px-4 py-3 sm:table-cell"><Badge tone={QUOTATION_STATUS[r.status].tone}>{t(QUOTATION_STATUS[r.status].label)}</Badge></td>
              </tr>
            ))}
            {!loading && rows.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">{t('noQuotations')}</td></tr>}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="text-center"><button className="btn-secondary" onClick={() => setLimit((l) => l + PAGE)}>{t('navMore')}…</button></div>
      )}
    </div>
  )
}
