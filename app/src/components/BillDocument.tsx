import { docT } from '../i18n/docStrings'
import { formatDate, formatQty, lineAmount, type SharedBill } from '../lib/document'
import { formatRupees } from '../lib/money'
import { UpiQr } from './UpiQr'

/**
 * The bill as printed and as the customer sees it (PRD §7).
 * Text follows the bill's own language. Fits A4 and A5 (print CSS in index.css).
 */
export function BillDocument({ doc }: { doc: SharedBill }) {
  const lang = doc.language
  const T = (k: Parameters<typeof docT>[1], v?: Record<string, string>) => docT(lang, k, v)
  const { studio, totals } = doc
  const footer = lang === 'ta' && studio.footer_note_ta ? studio.footer_note_ta : studio.footer_note_en
  const showQr = !doc.cancelled && totals.balance > 0 && !!studio.upi_id

  return (
    <article lang={lang} className="bill-doc mx-auto w-full max-w-[720px] bg-white text-slate-900 print:max-w-none">
      <header className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          {studio.logo_url && <img src={studio.logo_url} alt="" className="h-16 w-16 object-contain" />}
          <div>
            <h1 className="text-xl font-bold leading-tight">{studio.name}</h1>
            {studio.address && <p className="whitespace-pre-line text-sm text-slate-600">{studio.address}</p>}
            {studio.phone && <p className="text-sm text-slate-600">{T('phone')}: {studio.phone}</p>}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-lg font-bold tracking-wider">{T('bill')}</div>
          <div className="text-sm">{T('number')} <span className="font-semibold">{doc.number}</span></div>
          <div className="text-sm">{T('date')}: {formatDate(doc.date, lang)}</div>
          {(doc.cancelled || totals.status === 'paid') && (
            <div className={`mt-2 inline-block -rotate-3 rounded border-2 px-2 py-0.5 text-sm font-bold tracking-widest ${doc.cancelled ? 'border-red-700 text-red-700' : 'border-green-700 text-green-700'}`}>
              {doc.cancelled ? T('cancelledStamp') : T('paidStamp')}
            </div>
          )}
        </div>
      </header>

      {doc.customer && (
        <section className="mt-4 text-sm">
          <div className="text-xs uppercase tracking-wide text-slate-500">{T('billedTo')}</div>
          <div className="font-semibold">{doc.customer.name}</div>
          {doc.customer.phone && <div className="text-slate-600">{doc.customer.phone}</div>}
        </section>
      )}

      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2 font-medium">{T('item')}</th>
            <th className="w-14 py-2 text-right font-medium">{T('qty')}</th>
            <th className="w-24 py-2 text-right font-medium">{T('rate')}</th>
            <th className="w-28 py-2 text-right font-medium">{T('amount')}</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l, i) => (
            <tr key={i} className="border-b border-slate-100 align-top">
              <td className="py-2 pr-2">
                {l.description}
                {!!l.discount && <div className="text-xs text-slate-500">{T('discount')}: −{formatRupees(l.discount)}</div>}
              </td>
              <td className="py-2 text-right tabular-nums">{formatQty(Number(l.qty))}</td>
              <td className="py-2 text-right tabular-nums">{formatRupees(l.rate)}</td>
              <td className="py-2 text-right tabular-nums">{formatRupees(lineAmount(l))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex flex-col-reverse gap-6 sm:flex-row sm:items-start sm:justify-between print:flex-row print:items-start print:justify-between">
        <div className="text-sm">
          {showQr && (
            <div className="flex items-center gap-3">
              <UpiQr upiId={studio.upi_id} name={studio.name} amountPaise={totals.balance} note={doc.number} size={112} className="rounded border border-slate-200" />
              <div>
                <div className="font-semibold">{T('scanToPay', { amount: formatRupees(totals.balance) })}</div>
                <div className="text-slate-600">UPI: {studio.upi_id}</div>
                <div className="text-slate-500">{T('anyUpiApp')}</div>
              </div>
            </div>
          )}
          {doc.payments.length > 0 && (
            <div className="mt-3">
              <div className="text-xs uppercase tracking-wide text-slate-500">{T('payments')}</div>
              {doc.payments.map((p, i) => (
                <div key={i} className="tabular-nums">
                  {formatDate(p.date, lang)} · {lang === 'ta' && p.method_ta ? p.method_ta : p.method_en} · {formatRupees(p.amount)}
                </div>
              ))}
            </div>
          )}
        </div>

        <dl className="w-full text-sm sm:w-72 print:w-72">
          {doc.discount > 0 && (
            <>
              <Row label={T('subtotal')} value={formatRupees(totals.subtotal)} />
              <Row label={`${T('discount')}${doc.discount_label ? ` (${doc.discount_label})` : ''}`} value={`−${formatRupees(doc.discount)}`} />
            </>
          )}
          <Row label={T('total')} value={formatRupees(totals.total)} strong />
          {totals.paid > 0 && <Row label={T('paid')} value={formatRupees(totals.paid)} />}
          {!doc.cancelled && totals.balance > 0 && <Row label={T('balance')} value={formatRupees(totals.balance)} strong boxed />}
        </dl>
      </div>

      {footer && <footer className="mt-8 border-t border-slate-200 pt-3 text-center text-sm text-slate-600">{footer}</footer>}
    </article>
  )
}

function Row({ label, value, strong, boxed }: { label: string; value: string; strong?: boolean; boxed?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 py-1 ${strong ? 'text-base font-bold' : ''} ${boxed ? 'mt-1 rounded border-2 border-slate-800 px-2' : ''}`}>
      <dt>{label}</dt>
      <dd className="whitespace-nowrap tabular-nums">{value}</dd>
    </div>
  )
}
