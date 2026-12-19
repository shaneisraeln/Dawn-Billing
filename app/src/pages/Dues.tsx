import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PaymentForm, type PaymentInput } from '../components/PaymentForm'
import { Badge, Money, Notice } from '../components/ui'
import { useI18n } from '../i18n/I18nProvider'
import { formatDate, shareUrl } from '../lib/document'
import { formatRupees } from '../lib/money'
import { paymentError } from '../lib/paymentErrors'
import { supabase } from '../lib/supabase'
import type { Lang } from '../lib/types'
import { reminderMessage, whatsappUrl, type WhatsappTemplates } from '../lib/whatsapp'

type Due = {
  id: string
  number: string
  kind: 'counter' | 'booking'
  date: string
  language: Lang
  share_token: string
  customer_name: string | null
  customer_phone: string | null
  total: number
  paid: number
  balance: number
  age_days: number
  last_event_date: string | null
  last_reminder_at: string | null
  reminder_count: number
  overdue: boolean
}

type AgeFilter = 'all' | '7' | '30' | 'overdue'

function isToday(ts: string) {
  const d = new Date(ts)
  const n = new Date()
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
}

export function Dues() {
  const { t, lang } = useI18n()
  const [rows, setRows] = useState<Due[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [studio, setStudio] = useState('')
  const [templates, setTemplates] = useState<WhatsappTemplates>({})
  const [search, setSearch] = useState('')
  const [age, setAge] = useState<AgeFilter>('all')
  const [paying, setPaying] = useState<Due | null>(null)
  const [payError, setPayError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [paidNote, setPaidNote] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [{ data, error: err }, { data: s }] = await Promise.all([
      supabase.from('dues_list').select('*').order('date').order('number'),
      supabase.from('studio_settings').select('name, whatsapp_templates').single(),
    ])
    setError(err ? err.message : null)
    setRows((data ?? []) as Due[])
    setStudio(s?.name ?? '')
    setTemplates((s?.whatsapp_templates ?? {}) as WhatsappTemplates)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (q && !(r.customer_name ?? '').toLowerCase().includes(q) && !(r.customer_phone ?? '').includes(q) && !r.number.toLowerCase().includes(q)) return false
      if (age === '7') return r.age_days > 7
      if (age === '30') return r.age_days > 30
      if (age === 'overdue') return r.overdue
      return true
    })
  }, [rows, search, age])

  const totals = useMemo(() => ({
    due: rows.reduce((s, r) => s + r.balance, 0),
    bills: rows.length,
    customers: new Set(rows.map((r) => r.customer_phone || r.customer_name || r.id)).size,
    overdue: rows.filter((r) => r.overdue).reduce((s, r) => s + r.balance, 0),
  }), [rows])

  function reminderHref(r: Due) {
    return whatsappUrl(r.customer_phone, reminderMessage({
      lang: r.language, templates, customer: r.customer_name ?? '', studio, number: r.number,
      total: r.total, balance: r.balance, link: shareUrl(r.share_token),
    }))
  }

  async function logReminder(r: Due) {
    // Record it so the list shows when the customer was last reminded.
    await supabase.from('reminders').insert({ bill_id: r.id, language: r.language })
    load()
  }

  async function pay(p: PaymentInput) {
    if (!paying) return
    setBusy(true)
    setPayError(null)
    const { error: err } = await supabase.rpc('add_payment', { p_bill: paying.id, p_amount: p.amount, p_method: p.method, p_date: p.date, p_note: p.note })
    setBusy(false)
    if (err) return setPayError(paymentError(err.message, t))
    setPaidNote(`${paying.number}: ${t('paymentSaved', { amount: formatRupees(p.amount) })}`)
    setPaying(null)
    load()
  }

  const ageLabel = (n: number) => (n <= 0 ? t('today') : t('days', { n }))
  const lastReminder = (r: Due) =>
    !r.last_reminder_at ? <span className="text-slate-400">{t('never')}</span>
      : <>{isToday(r.last_reminder_at) ? t('remindedToday') : formatDate(r.last_reminder_at.slice(0, 10), lang)}{r.reminder_count > 1 && <span className="text-slate-500"> · {t('remindersSent', { n: r.reminder_count })}</span>}</>

  function Actions({ r, nowrap }: { r: Due; nowrap?: boolean }) {
    return (
      <div className={`flex justify-end gap-2 ${nowrap ? 'flex-col items-end whitespace-nowrap' : 'flex-wrap'}`}>
        {r.customer_phone ? (
          <a href={reminderHref(r)} target="_blank" rel="noopener noreferrer" onClick={() => logReminder(r)}
            className="btn min-h-10 bg-green-600 px-3 text-white hover:bg-green-700">{t('whatsappReminder')}</a>
        ) : (
          <span className="self-center text-xs text-slate-500">{t('noPhone')}</span>
        )}
        <button className="btn-secondary min-h-10 px-3" onClick={() => { setPaying(r); setPayError(null) }}>+ {t('addPayment')}</button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('navDues')}</h1>
        <p className="text-sm text-slate-600">{t('duesHelp')}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4"><div className="text-sm text-slate-500">{t('totalToCollect')}</div><Money paise={totals.due} className="mt-1 block text-2xl font-bold" /></div>
        <div className="card p-4"><div className="text-sm text-slate-500">{t('billsWithBalance')}</div><div className="mt-1 text-2xl font-bold">{totals.bills}</div></div>
        <div className="card p-4"><div className="text-sm text-slate-500">{t('customersOwing')}</div><div className="mt-1 text-2xl font-bold">{totals.customers}</div></div>
        <div className="card p-4"><div className="text-sm text-slate-500">{t('overdueAmount')}</div><Money paise={totals.overdue} className={`mt-1 block text-2xl font-bold ${totals.overdue ? 'text-red-700' : ''}`} /></div>
      </div>

      <div className="flex flex-wrap gap-3">
        <input aria-label={t('search')} placeholder={`${t('search')}: ${t('customer')}, ${t('phone')}, ${t('billNo')}`} className="input max-w-sm flex-1"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label={t('age')} className="input w-auto" value={age} onChange={(e) => setAge(e.target.value as AgeFilter)}>
          <option value="all">{t('ageAll')}</option>
          <option value="7">{t('ageOver7')}</option>
          <option value="30">{t('ageOver30')}</option>
          <option value="overdue">{t('overdueOnly')}</option>
        </select>
      </div>

      {error && <Notice kind="error">{t('errorGeneric', { message: error })}</Notice>}
      {paidNote && <Notice kind="success">{paidNote}</Notice>}

      {!loading && shown.length === 0 && <div className="card p-8 text-center text-slate-500">{t('noDues')}</div>}

      {/* Phones and narrow screens: cards */}
      <div className="space-y-3 xl:hidden">
        {shown.map((r) => (
          <div key={r.id} className={`card p-4 ${r.overdue ? 'border-l-4 border-l-red-600' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold">{r.customer_name ?? t('walkIn')}</div>
                {r.customer_phone && <div className="text-sm text-slate-500">{r.customer_phone}</div>}
                <Link to={`/bills/${r.id}`} className="text-sm text-brand-700 hover:underline">{r.number}</Link>
                <span className="text-sm text-slate-500"> · {formatDate(r.date, lang)}</span>
              </div>
              <div className="text-right">
                <Money paise={r.balance} className="text-lg font-bold text-amber-800" />
                <div className="text-xs text-slate-500">{t('paid')} {formatRupees(r.paid)} / {formatRupees(r.total)}</div>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <Badge tone={r.overdue ? 'amber' : 'grey'}>{ageLabel(r.age_days)}</Badge>
              {r.last_event_date && r.last_event_date < new Date().toISOString().slice(0, 10) && <Badge tone="amber">{t('eventOver')}</Badge>}
              <span className="text-slate-600">{t('lastReminder')}: {lastReminder(r)}</span>
            </div>
            <div className="mt-3"><Actions r={r} /></div>
          </div>
        ))}
      </div>

      {/* Wide screens: table */}
      {shown.length > 0 && (
        <div className="card hidden overflow-x-auto xl:block">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">{t('customer')}</th>
                <th className="px-4 py-3 font-medium">{t('billNo')}</th>
                <th className="px-4 py-3 text-right font-medium">{t('balance')}</th>
                <th className="px-4 py-3 font-medium">{t('age')}</th>
                <th className="px-4 py-3 font-medium">{t('lastReminder')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((r) => (
                <tr key={r.id} className={r.overdue ? 'bg-red-50/60' : ''}>
                  <td className={`px-4 py-3 ${r.overdue ? 'border-l-4 border-l-red-600' : ''}`}>
                    <div className="font-medium">{r.customer_name ?? t('walkIn')}</div>
                    {r.customer_phone && <div className="text-xs text-slate-500">{r.customer_phone}</div>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <Link to={`/bills/${r.id}`} className="font-semibold text-brand-700 hover:underline">{r.number}</Link>
                    <div className="text-xs text-slate-500">{formatDate(r.date, lang)}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <Money paise={r.balance} className="font-bold text-amber-800" />
                    <div className="text-xs text-slate-500">{t('paid')} {formatRupees(r.paid)} / {formatRupees(r.total)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1 whitespace-nowrap">
                      <Badge tone={r.overdue ? 'amber' : 'grey'}>{ageLabel(r.age_days)}</Badge>
                      {r.last_event_date && r.last_event_date < new Date().toISOString().slice(0, 10) && <Badge tone="amber">{t('eventOver')}</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">{lastReminder(r)}</td>
                  <td className="px-4 py-3"><Actions r={r} nowrap /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {paying && (
        <PaymentForm title={`${t('addPayment')} · ${paying.number}`} intro={paying.customer_name ?? undefined}
          maxAmount={paying.balance} defaultAmount={paying.balance} submitLabel={t('savePayment')}
          busy={busy} error={payError} onSubmit={pay} onClose={() => setPaying(null)} />
      )}
    </div>
  )
}
