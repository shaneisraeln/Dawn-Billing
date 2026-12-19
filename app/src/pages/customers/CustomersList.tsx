import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Money, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { formatDate } from '../../lib/document'
import { supabase } from '../../lib/supabase'
import { CustomerForm } from './CustomerForm'

export type CustomerRow = {
  id: string
  name: string
  phone: string | null
  address: string | null
  notes: string | null
  created_at: string
  bill_count: number
  quotation_count: number
  total_billed: number
  total_paid: number
  balance: number
  last_activity: string
}

type Sort = 'recent' | 'name' | 'owes'
const PAGE = 50

export function CustomersList() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const [rows, setRows] = useState<CustomerRow[]>([])
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<Sort>('recent')
  const [limit, setLimit] = useState(PAGE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    let alive = true
    const timer = setTimeout(async () => {
      let q = supabase.from('customer_list').select('*').limit(limit + 1)
      q = sort === 'name' ? q.order('name') : sort === 'owes' ? q.order('balance', { ascending: false }).order('name') : q.order('last_activity', { ascending: false })
      const s = search.trim().replace(/[%,()]/g, '')
      if (s) q = q.or(`name.ilike.%${s}%,phone.ilike.%${s.replace(/\D/g, '') || s}%`)
      const { data, error: err } = await q
      if (!alive) return
      setError(err ? err.message : null)
      setRows((data ?? []) as CustomerRow[])
      setLoading(false)
    }, 200)
    return () => { alive = false; clearTimeout(timer) }
  }, [search, sort, limit])

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('navCustomers')}</h1>
        <button className="btn-primary" onClick={() => setAdding(true)}>+ {t('addCustomer')}</button>
      </div>
      <div className="flex flex-wrap gap-3">
        <input aria-label={t('search')} placeholder={`${t('search')}: ${t('customerName')}, ${t('phone')}`} className="input max-w-sm flex-1"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Sort" className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="recent">{t('sortRecent')}</option>
          <option value="name">{t('sortName')}</option>
          <option value="owes">{t('sortOwes')}</option>
        </select>
      </div>
      {error && <Notice kind="error">{t('errorGeneric', { message: error })}</Notice>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">{t('customer')}</th>
              <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">{t('billed')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('owes')}</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">{t('lastActivity')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, limit).map((r) => (
              <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/customers/${r.id}`)}>
                <td className="px-4 py-3">
                  <Link to={`/customers/${r.id}`} className="font-semibold text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>{r.name}</Link>
                  <div className="text-xs text-slate-500">
                    {r.phone ?? '—'} · {r.bill_count} {t('bills').toLowerCase()} · {r.quotation_count} {t('quotations').toLowerCase()}
                  </div>
                </td>
                <td className="hidden px-4 py-3 text-right sm:table-cell"><Money paise={r.total_billed} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-right">{r.balance > 0 ? <Money paise={r.balance} className="font-semibold text-amber-800" /> : '—'}</td>
                <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 md:table-cell">{formatDate(r.last_activity.slice(0, 10), lang)}</td>
              </tr>
            ))}
            {!loading && rows.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">{search.trim() ? t('noMatches') : t('noCustomers')}</td></tr>}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="text-center"><button className="btn-secondary" onClick={() => setLimit((l) => l + PAGE)}>{t('navMore')}…</button></div>
      )}

      {adding && (
        <CustomerForm initial={{ name: search.replace(/\d/g, '').trim(), phone: search.replace(/\D/g, '') || null, address: null, notes: null }}
          onClose={() => setAdding(false)} onSaved={(id) => navigate(`/customers/${id}`)} />
      )}
    </div>
  )
}
