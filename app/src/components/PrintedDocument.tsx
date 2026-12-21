import type { ReactNode } from 'react'
import { docT, type DocKey } from '../i18n/docStrings'
import { formatDate, formatQty, formatTime, lineAmount, type DocEvent, type SharedDoc } from '../lib/document'
import { formatRupees } from '../lib/money'

/**
 * A bill or quotation as printed and as the customer sees it (PRD §7).
 * Text follows the document's own language. Printed on A5 (print CSS in index.css).
 */
export function PrintedDocument({ doc }: { doc: SharedDoc }) {
  const lang = doc.language
  const T = (k: DocKey, v?: Record<string, string>) => docT(lang, k, v)
  const { studio } = doc
  const isBill = doc.type === 'bill'
  const footer = lang === 'ta' && studio.footer_note_ta ? studio.footer_note_ta : studio.footer_note_en

  const stamp: { text: string; tone: 'green' | 'red' | 'grey' } | null = isBill
    ? doc.cancelled ? { text: T('cancelledStamp'), tone: 'red' } : null
    : doc.status === 'accepted' ? { text: T('acceptedStamp'), tone: 'green' }
      : doc.status === 'declined' ? { text: T('declinedStamp'), tone: 'red' }
        : doc.status === 'expired' ? { text: T('expiredStamp'), tone: 'grey' } : null
  const stampTone = { green: 'border-green-700 text-green-700', red: 'border-red-700 text-red-700', grey: 'border-slate-500 text-slate-500' }


  return (
    <article lang={lang} className="bill-doc mx-auto w-full max-w-[720px] bg-white text-slate-900 print:max-w-none">
      <header className="flex flex-col gap-3 border-b-2 border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4 print:flex-row print:items-start print:justify-between">
        <div className="flex items-start gap-3">
          {studio.logo_url && <img src={studio.logo_url} alt="" className="doc-logo h-16 w-16 object-contain" />}
          <div>
            <h1 className="text-xl font-bold leading-tight">{studio.name}</h1>
            {studio.address && <p className="whitespace-pre-line text-sm text-slate-600">{studio.address}</p>}
            {studio.phone && <p className="text-sm text-slate-600">{T('phone')}: {studio.phone}</p>}
          </div>
        </div>
        <div className="shrink-0 sm:text-right print:text-right">
          <div className="text-lg font-bold tracking-wider">{isBill ? T('bill') : T('quotation')}</div>
          <div className="text-sm">{T('number')} <span className="font-semibold">{doc.number}</span></div>
          <div className="text-sm">{T('date')}: {formatDate(doc.date, lang)}</div>
          {!isBill && doc.valid_until && <div className="text-sm">{T('validUntil')}: {formatDate(doc.valid_until, lang)}</div>}
          {stamp && (
            <div className={`mt-2 inline-block -rotate-3 rounded border-2 px-2 py-0.5 text-sm font-bold tracking-widest ${stampTone[stamp.tone]}`}>{stamp.text}</div>
          )}
        </div>
      </header>

      {doc.customer && (
        <section className="mt-4 text-sm">
          <div className="text-xs uppercase tracking-wide text-slate-500">{isBill ? T('billedTo') : T('preparedFor')}</div>
          <div className="font-semibold">{doc.customer.name}</div>
          {doc.customer.phone && <div className="text-slate-600">{doc.customer.phone}</div>}
          {doc.customer.email && <div className="text-slate-600">{doc.customer.email}</div>}
        </section>
      )}

      {isBill && doc.description && (
        <p className="mt-3 whitespace-pre-line rounded border-l-4 border-slate-300 bg-slate-50 px-3 py-2 text-sm print:bg-transparent">{doc.description}</p>
      )}

      {doc.events.length > 0 && <EventsTable events={doc.events} T={T} lang={lang} />}

      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2 font-medium">{T('item')}</th>
            <th className="hidden w-14 py-2 text-right font-medium sm:table-cell print:table-cell">{T('qty')}</th>
            <th className="hidden w-24 py-2 text-right font-medium sm:table-cell print:table-cell">{T('rate')}</th>
            <th className="w-28 py-2 text-right font-medium">{T('amount')}</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l, i) => (
            <tr key={i} className="border-b border-slate-100 align-top">
              <td className="py-2 pr-2">
                <div className={l.details ? 'font-medium' : ''}>{l.description}</div>
                {l.details && <div className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-slate-600">{l.details}</div>}
                <div className="text-xs text-slate-500 tabular-nums sm:hidden print:hidden">{formatQty(Number(l.qty))} × {formatRupees(l.rate)}</div>
              </td>
              <td className="hidden py-2 text-right tabular-nums sm:table-cell print:table-cell">{formatQty(Number(l.qty))}</td>
              <td className="hidden py-2 text-right tabular-nums sm:table-cell print:table-cell">{formatRupees(l.rate)}</td>
              <td className="whitespace-nowrap py-2 pl-2 text-right tabular-nums">{formatRupees(lineAmount(l))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex justify-end">
        <dl className="w-full text-sm sm:w-72 print:w-72">
          <Row label={T('total')} value={formatRupees(doc.totals.total)} strong />
        </dl>
      </div>

      {!isBill && doc.terms && (
        <Section title={T('terms')}>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{doc.terms}</p>
        </Section>
      )}

      {isBill && (
        <div className="mt-6 flex justify-end break-inside-avoid">
          <div className="w-48 text-center text-xs text-slate-700">
            <div>{T('forStudio', { studio: studio.name })}</div>
            {studio.signature_url
              ? <img src={studio.signature_url} alt={T('authorisedSignatory')} className="doc-signature mx-auto my-1 h-14 max-w-full object-contain" />
              : <div className="h-14" />}
            <div className="border-t border-slate-400 pt-1 font-medium">{T('authorisedSignatory')}</div>
          </div>
        </div>
      )}

      {footer && <footer className="mt-6 border-t border-slate-200 pt-3 text-center text-sm text-slate-600">{footer}</footer>}

      {isBill && (
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-end gap-2 text-[11px] text-slate-600 break-inside-avoid">
          <span className="font-semibold">E&amp;OE</span>
          <span className="text-center">{T('jurisdictionLine', { city: studio.jurisdiction || 'Coimbatore' })}</span>
          <span />
        </div>
      )}
    </article>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 break-inside-avoid">
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
      {children}
    </section>
  )
}

function EventsTable({ events, T, lang }: { events: DocEvent[]; T: (k: DocKey) => string; lang: 'en' | 'ta' }) {
  const hasTime = events.some((e) => e.start_time || e.end_time)
  const hasVenue = events.some((e) => e.venue)
  return (
    <Section title={T('events')}>
      <ul className="divide-y divide-slate-100 text-sm sm:hidden print:hidden">
        {events.map((e, i) => (
          <li key={i} className="py-1.5">
            <div className="font-medium">{e.name}</div>
            <div className="text-slate-600">
              {formatDate(e.date, lang)}
              {(e.start_time || e.end_time) && ` · ${[formatTime(e.start_time), formatTime(e.end_time)].filter(Boolean).join(' – ')}`}
            </div>
            {e.venue && <div className="text-slate-600">{e.venue}</div>}
          </li>
        ))}
      </ul>
      <table className="hidden w-full text-sm sm:table print:table">
        <thead>
          <tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-1.5 font-medium">{T('event')}</th>
            <th className="py-1.5 font-medium">{T('date')}</th>
            {hasTime && <th className="py-1.5 font-medium">{T('time')}</th>}
            {hasVenue && <th className="py-1.5 font-medium">{T('venue')}</th>}
          </tr>
        </thead>
        <tbody>
          {events.map((e, i) => (
            <tr key={i} className="border-b border-slate-100 align-top">
              <td className="py-1.5 pr-2 font-medium">{e.name}</td>
              <td className="whitespace-nowrap py-1.5 pr-2">{formatDate(e.date, lang)}</td>
              {hasTime && <td className="whitespace-nowrap py-1.5 pr-2">{[formatTime(e.start_time), formatTime(e.end_time)].filter(Boolean).join(' – ')}</td>}
              {hasVenue && <td className="py-1.5">{e.venue}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 border-t-2 border-slate-800 py-1.5 ${strong ? 'text-base font-bold' : ''}`}>
      <dt>{label}</dt>
      <dd className="whitespace-nowrap tabular-nums">{value}</dd>
    </div>
  )
}
