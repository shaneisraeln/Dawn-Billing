import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Checkbox, Notice } from '../components/ui'
import { useI18n } from '../i18n/I18nProvider'
import { formatDate, formatTime } from '../lib/document'
import { addDays, docLink, fetchEvents, isoDate, type EventRow } from '../lib/events'
import { formatRupees } from '../lib/money'

type Range = 'next30' | 'upcoming' | 'past30'

export function Events() {
  const { t, lang } = useI18n()
  const [range, setRange] = useState<Range>('upcoming')
  const [includePending, setIncludePending] = useState(true)
  const [rows, setRows] = useState<EventRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const today = isoDate()

  useEffect(() => {
    let alive = true
    const opts = range === 'next30' ? { from: today, to: addDays(today, 30) }
      : range === 'upcoming' ? { from: today } : { from: addDays(today, -30), to: addDays(today, -1), ascending: false }
    fetchEvents({ ...opts, includePending }).then(({ data, error: err }) => {
      if (!alive) return
      setError(err ? err.message : null)
      setRows((data ?? []) as EventRow[])
      setLoading(false)
    })
    return () => { alive = false }
  }, [range, includePending, today])

  const groups = useMemo(() => {
    const m = new Map<string, EventRow[]>()
    for (const r of rows) m.set(r.date, [...(m.get(r.date) ?? []), r])
    return [...m.entries()]
  }, [rows])

  const dayLabel = (d: string) => d === today ? t('today') : d === addDays(today, 1) ? t('tomorrow') : null
  const weekday = (d: string) => {
    const [y, m, day] = d.split('-').map(Number)
    return new Intl.DateTimeFormat(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'long' }).format(new Date(y, m - 1, day))
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('navEvents')}</h1>
        <p className="text-sm text-slate-600">{t('eventsHelp')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="group" className="inline-flex overflow-hidden rounded-md border border-slate-300 bg-white text-sm">
          {(['upcoming', 'next30', 'past30'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}
              className={`min-h-10 px-3 font-medium ${range === r ? 'bg-brand-600 text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
              {t(r === 'next30' ? 'rangeNext30' : r === 'upcoming' ? 'rangeAllUpcoming' : 'rangePast30')}
            </button>
          ))}
        </div>
        <Checkbox checked={includePending} onChange={setIncludePending} label={t('showPending')} />
      </div>

      {error && <Notice kind="error">{t('errorGeneric', { message: error })}</Notice>}
      {!loading && groups.length === 0 && <div className="card p-8 text-center text-slate-500">{t('noEventsInRange')}</div>}

      {groups.map(([date, list]) => (
        <section key={date} className="card">
          <h2 className="flex items-baseline gap-2 border-b border-slate-200 px-4 py-2.5">
            <span className="font-semibold">{dayLabel(date) ?? formatDate(date, lang)}</span>
            <span className="text-sm text-slate-500">{dayLabel(date) ? `${formatDate(date, lang)} · ` : ''}{weekday(date)}</span>
          </h2>
          <ul className="divide-y divide-slate-100">
            {list.map((e) => (
              <li key={`${e.source}-${e.id}`} className={`flex flex-wrap items-start gap-3 px-4 py-3 ${e.source === 'pending' ? 'bg-slate-50' : ''}`}>
                <div className="w-24 shrink-0 text-sm font-medium tabular-nums text-slate-700">
                  {e.start_time ? formatTime(e.start_time) : '—'}
                  {e.end_time && <div className="text-xs font-normal text-slate-500">{formatTime(e.end_time)}</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{e.name}</span>
                    {e.source === 'booked' ? <Badge tone="green">{t('booked')}</Badge> : <Badge tone="grey">{t('notConfirmed')}</Badge>}
                  </div>
                  <div className="text-sm text-slate-700">{e.customer_name}</div>
                  {e.venue && <div className="text-sm text-slate-500">{e.venue}</div>}
                </div>
                <div className="flex flex-col items-end gap-1 text-sm">
                  <Link to={docLink(e)} className="font-medium text-brand-700 hover:underline">{e.doc_number}</Link>
                  {e.balance !== null && e.balance > 0 && <span className="text-xs font-medium text-amber-800">{t('dueAmount', { amount: formatRupees(e.balance) })}</span>}
                  {e.customer_phone && <a href={`tel:+91${e.customer_phone}`} className="text-xs text-brand-700 hover:underline">{t('call')} {e.customer_phone}</a>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
