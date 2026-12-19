import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Icon } from '../components/AppLayout'
import { Badge, Money, Notice } from '../components/ui'
import { useI18n } from '../i18n/I18nProvider'
import { BILL_STATUS, formatDate, formatTime, QUOTATION_STATUS, type BillStatus, type QuotationStatus } from '../lib/document'
import { addDays, docLink, fetchEvents, isoDate, type EventRow } from '../lib/events'
import { formatRupees } from '../lib/money'
import { supabase } from '../lib/supabase'

type Summary = {
  today_collection: number
  today_payments: number
  month_collection: number
  to_collect: number
  overdue: number
  dues_count: number
  open_quotations: number
  events_7_days: number
}

type RecentBill = { id: string; number: string; date: string; customer_name: string | null; total: number; status: BillStatus }
type RecentQuote = { id: string; number: string; customer_name: string; total: number; status: QuotationStatus; first_event_date: string | null }

export function Dashboard() {
  const { t, lang } = useI18n()
  const { member } = useAuth()
  const [summary, setSummary] = useState<Summary | null>(null)
  const [events, setEvents] = useState<EventRow[]>([])
  const [bills, setBills] = useState<RecentBill[]>([])
  const [quotes, setQuotes] = useState<RecentQuote[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const today = isoDate()

  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.rpc('dashboard_summary'),
      fetchEvents({ from: today, includePending: true, limit: 6 }),
      supabase.from('bill_list').select('id, number, date, customer_name, total, status').order('created_at', { ascending: false }).limit(5),
      supabase.from('quotation_list').select('id, number, customer_name, total, status, first_event_date').order('created_at', { ascending: false }).limit(5),
    ]).then(([s, e, b, q]) => {
      if (!alive) return
      const err = s.error ?? e.error ?? b.error ?? q.error
      setError(err ? err.message : null)
      setSummary(s.data as Summary)
      setEvents((e.data ?? []) as EventRow[])
      setBills((b.data ?? []) as RecentBill[])
      setQuotes((q.data ?? []) as RecentQuote[])
      setLoaded(true)
    })
    return () => { alive = false }
  }, [today])

  const quick = [
    { to: '/bills/new', label: t('newBill'), icon: 'bill' as const, primary: true },
    { to: '/quotations/new', label: t('newQuotation'), icon: 'quote' as const, primary: true },
    { to: '/dues', label: t('navDues'), icon: 'rupee' as const, primary: false },
    { to: '/events', label: t('navEvents'), icon: 'calendar' as const, primary: false },
  ]

  const dayLabel = (d: string) => (d === today ? t('today') : d === addDays(today, 1) ? t('tomorrow') : formatDate(d, lang))

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-2xl font-semibold">{t('welcome')}, {member?.name}</h1>

      {/* Four big buttons (PRD S2) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {quick.map((q) => (
          <Link key={q.to} to={q.to}
            className={`flex min-h-20 items-center gap-3 rounded-lg px-4 text-base font-semibold shadow-sm transition ${q.primary ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border border-slate-200 bg-white text-slate-800 hover:border-brand-600'}`}>
            <Icon name={q.icon} className="h-7 w-7 shrink-0" />
            <span className="leading-tight">{q.label}</span>
          </Link>
        ))}
      </div>

      {error && <Notice kind="error">{t('errorGeneric', { message: error })}</Notice>}

      {/* Figures */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('todayCollection')} to="/bills" value={summary ? <Money paise={summary.today_collection} /> : '…'}
          sub={summary ? t('paymentsCount', { n: summary.today_payments }) : ''} />
        <Stat label={t('totalToCollect')} to="/dues" value={summary ? <Money paise={summary.to_collect} /> : '…'}
          sub={summary?.overdue ? <span className="font-medium text-red-700">{t('overdueOf', { amount: formatRupees(summary.overdue) })}</span> : summary ? `${summary.dues_count} ${t('navBills').toLowerCase()}` : ''} />
        <Stat label={t('thisMonth')} to="/bills" value={summary ? <Money paise={summary.month_collection} /> : '…'} />
        <Stat label={t('openQuotations')} to="/quotations" value={summary ? summary.open_quotations : '…'}
          sub={summary ? `${t('eventsNext7')}: ${summary.events_7_days}` : ''} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title={t('nextEvents')} to="/events">
          {events.length === 0 && <Empty />}
          {events.map((e) => (
            <Link key={`${e.source}-${e.id}`} to={docLink(e)} className="flex items-start justify-between gap-2 px-4 py-2.5 hover:bg-slate-50">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{e.name} · {e.customer_name}</div>
                <div className="text-xs text-slate-500">{dayLabel(e.date)}{e.start_time ? ` · ${formatTime(e.start_time)}` : ''}{e.venue ? ` · ${e.venue}` : ''}</div>
              </div>
              {e.source === 'pending' && <Badge tone="grey">{t('notConfirmed')}</Badge>}
            </Link>
          ))}
        </Panel>

        <Panel title={t('recentBills')} to="/bills">
          {bills.length === 0 && <Empty />}
          {bills.map((b) => (
            <Link key={b.id} to={`/bills/${b.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-slate-50">
              <div className="min-w-0">
                <div className="text-sm font-medium">{b.number} <span className="font-normal text-slate-600">· {b.customer_name ?? t('walkIn')}</span></div>
                <div className="text-xs text-slate-500">{formatDate(b.date, lang)}</div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Money paise={b.total} className="text-sm font-semibold" />
                <Badge tone={BILL_STATUS[b.status].tone}>{t(BILL_STATUS[b.status].label)}</Badge>
              </div>
            </Link>
          ))}
        </Panel>

        <Panel title={t('recentQuotations')} to="/quotations">
          {quotes.length === 0 && <Empty />}
          {quotes.map((q) => (
            <Link key={q.id} to={`/quotations/${q.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-slate-50">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{q.number} <span className="font-normal text-slate-600">· {q.customer_name}</span></div>
                <div className="text-xs text-slate-500">{q.first_event_date ? formatDate(q.first_event_date, lang) : '—'}</div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Money paise={q.total} className="text-sm font-semibold" />
                <Badge tone={QUOTATION_STATUS[q.status].tone}>{t(QUOTATION_STATUS[q.status].label)}</Badge>
              </div>
            </Link>
          ))}
        </Panel>
      </div>
    </div>
  )

  function Empty() {
    return <p className="px-4 py-6 text-sm text-slate-500">{loaded ? t('nothingYet') : t('loading')}</p>
  }
}

function Stat({ label, value, sub, to }: { label: string; value: ReactNode; sub?: ReactNode; to: string }) {
  return (
    <Link to={to} className="card block p-3 hover:border-brand-600 sm:p-4">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-bold tabular-nums sm:text-2xl">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </Link>
  )
}

function Panel({ title, to, children }: { title: string; to: string; children: ReactNode }) {
  const { t } = useI18n()
  return (
    <section className="card">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="font-semibold">{title}</h2>
        <Link to={to} className="text-sm text-brand-600 hover:underline">{t('viewAll')}</Link>
      </div>
      <div className="divide-y divide-slate-100">{children}</div>
    </section>
  )
}
