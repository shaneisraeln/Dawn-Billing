import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Money, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { BILL_STATUS as STATUS, formatDate, type BillStatus } from '../../lib/document'
import { supabase } from '../../lib/supabase'

type Row = {
  id: string
  number: string
  kind: 'counter' | 'booking'
  date: string
  customer_name: string | null
  customer_phone: string | null
  total: number
  paid: number
  balance: number
  status: BillStatus
}

const PAGE = 50

export function BillsList() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const [rows, setRows] = useState<Row[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | BillStatus>('all')
  const [limit, setLimit] = useState(PAGE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const id = setTimeout(async () => {
      let q = supabase.from('bill_list').select('*').order('created_at', { ascending: false }).limit(limit + 1)
      if (status !== 'all') q = q.eq('status', status)
      const s = search.trim().replace(/[%,()]/g, '')
      if (s) q = q.or(`number.ilike.%${s}%,customer_name.ilike.%${s}%,customer_phone.ilike.%${s}%`)
      const { data, error: err } = await q
      if (!alive) return
      setError(err ? err.message : null)
      setRows((data ?? []) as Row[])
      setLoading(false)
    }, 200)
    return () => { alive = false; clearTimeout(id) }
  }, [search, status, limit])

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('navBills')}</h1>
        <Link to="/bills/new" className="btn-primary">+ {t('newBill')}</Link>
      </div>
      <div className="flex flex-wrap gap-3">
        <input aria-label={t('search')} placeholder={`${t('search')}: ${t('billNo')}, ${t('customer')}, ${t('phone')}`} className="input max-w-sm flex-1"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label={t('status')} className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">{t('all')}</option>
          {(Object.keys(STATUS) as BillStatus[]).map((s) => <option key={s} value={s}>{t(STATUS[s].label)}</option>)}
        </select>
      </div>
      {error && <Notice kind="error">{t('errorGeneric', { message: error })}</Notice>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">{t('billNo')}</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">{t('date')}</th>
              <th className="px-4 py-3 font-medium">{t('customer')}</th>
              <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">{t('total')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('balance')}</th>
              <th className="hidden px-4 py-3 font-medium sm:table-cell">{t('status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, limit).map((r) => (
              <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/bills/${r.id}`)}>
                <td className="whitespace-nowrap px-4 py-3">
                  <Link to={`/bills/${r.id}`} className="font-semibold text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>{r.number}</Link>
                  <div className="text-xs text-slate-500">{r.kind === 'counter' ? t('kindCounterShort') : t('kindBookingShort')}</div>
                </td>
                <td className="hidden whitespace-nowrap px-4 py-3 md:table-cell">{formatDate(r.date, lang)}</td>
                <td className="px-4 py-3">
                  <div>{r.customer_name ?? <span className="text-slate-400">{t('walkIn')}</span>}</div>
                  {r.customer_phone && <div className="text-xs text-slate-500">{r.customer_phone}</div>}
                </td>
                <td className="hidden px-4 py-3 text-right font-medium sm:table-cell"><Money paise={r.total} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-right">{r.balance > 0 && r.status !== 'cancelled' ? <Money paise={r.balance} className="font-medium text-amber-800" /> : '—'}
                  <div className="mt-1 sm:hidden"><Badge tone={STATUS[r.status].tone}>{t(STATUS[r.status].label)}</Badge></div>
                </td>
                <td className="hidden px-4 py-3 sm:table-cell"><Badge tone={STATUS[r.status].tone}>{t(STATUS[r.status].label)}</Badge></td>
              </tr>
            ))}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">{t('noBills')}</td></tr>}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="text-center"><button className="btn-secondary" onClick={() => setLimit((l) => l + PAGE)}>{t('navMore')}…</button></div>
      )}
    </div>
  )
}
