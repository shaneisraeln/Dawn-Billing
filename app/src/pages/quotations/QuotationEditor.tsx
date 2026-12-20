import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Field, IconButton, Money, MoneyInput, Notice, Trash } from '../../components/ui'
import type { StringKey } from '../../i18n/strings'
import { useI18n } from '../../i18n/I18nProvider'
import { formatRupees } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { nameOf, type EventType, type Item, type Lang, type Package, type PackageLine, type StudioSettings } from '../../lib/types'
import { useRows } from '../../lib/useRows'

type EventDraft = { key: string; name: string; date: string; start_time: string; end_time: string; venue: string }
type LineDraft = {
  key: string
  itemId: string | null
  packageId: string | null
  description: string
  details: string
  qty: number
  rate: number
  edited: boolean // typed by hand: don't re-translate on language change
  open: boolean
}

const ERRORS: Record<string, StringKey> = {
  name_required: 'errNameRequired',
  bad_phone: 'errPhoneRequired',
  bad_event: 'errBadEvent',
  no_lines: 'noLinesYet',
  locked: 'errLocked',
}

let seq = 0
const key = () => `k${seq++}`

function todayPlus(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function QuotationEditor() {
  const { t, lang } = useI18n()
  const { id } = useParams()
  const isNew = !id
  const navigate = useNavigate()

  const items = useRows<Item>('items', ['sort_order', 'name_en'])
  const packages = useRows<Package>('packages', ['sort_order', 'name_en'])
  const eventTypes = useRows<EventType>('event_types')
  const [pkgLines, setPkgLines] = useState<PackageLine[]>([])
  const [settings, setSettings] = useState<StudioSettings | null>(null)

  const [loaded, setLoaded] = useState(isNew)
  const [number, setNumber] = useState<string | null>(null)
  // Started from a customer's page: ?name=&phone= fill the customer in.
  const [params] = useSearchParams()
  const [name, setName] = useState(() => (isNew ? params.get('name') ?? '' : ''))
  const [phone, setPhone] = useState(() => (isNew ? params.get('phone') ?? '' : ''))
  const [knownName, setKnownName] = useState<string | null>(null)
  const [email, setEmail] = useState(() => (isNew ? params.get('email') ?? '' : ''))
  const [events, setEvents] = useState<EventDraft[]>([])
  const [lines, setLines] = useState<LineDraft[]>([])
  const [docLang, setDocLang] = useState<Lang | null>(null)
  const [validUntil, setValidUntil] = useState('')
  const [terms, setTerms] = useState<string | null>(null) // null = follow Settings
  const [notes, setNotes] = useState('')
  const [invalidMoney, setInvalidMoney] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    supabase.from('studio_settings').select('*').single().then(({ data }) => setSettings(data as StudioSettings))
    supabase.from('package_lines').select('*').order('sort_order').then(({ data }) => setPkgLines((data ?? []) as PackageLine[]))
  }, [])

  // Load an existing quotation.
  useEffect(() => {
    if (isNew) return
    ;(async () => {
      const { data: q, error: e } = await supabase.from('quotations')
        .select('*, customer:customers(name, phone, email), lines:doc_lines(*), events(*)').eq('id', id!).single()
      if (e || !q) return setError(t('errorGeneric', { message: e?.message ?? 'not found' }))
      setNumber(q.number)
      setName(q.customer?.name ?? '')
      setPhone(q.customer?.phone ?? '')
      setEmail(q.customer?.email ?? '')
      setDocLang(q.language)
      setValidUntil(q.valid_until ?? '')
      setTerms(q.terms ?? '')
      setNotes(q.notes ?? '')
      setEvents([...q.events].sort((a, b) => a.date.localeCompare(b.date) || (a.start_time ?? '').localeCompare(b.start_time ?? ''))
        .map((ev) => ({ key: key(), name: ev.name, date: ev.date, start_time: ev.start_time?.slice(0, 5) ?? '', end_time: ev.end_time?.slice(0, 5) ?? '', venue: ev.venue ?? '' })))
      setLines([...q.lines].sort((a, b) => a.sort_order - b.sort_order).map((l) => ({
        key: key(), itemId: l.item_id, packageId: l.package_id, description: l.description, details: l.details ?? '',
        qty: Number(l.qty), rate: l.rate, edited: true, open: false,
      })))
      setLoaded(true)
    })()
  }, [id, isNew, t])

  const L: Lang = docLang ?? settings?.default_language ?? 'en'
  const validDefault = settings ? todayPlus(settings.quotation_valid_days) : ''
  const validValue = validUntil || validDefault
  const termsValue = terms ?? (settings ? (L === 'ta' && settings.quotation_terms_ta ? settings.quotation_terms_ta : settings.quotation_terms_en) : '')

  // Warn before closing the tab with unsaved work.
  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  // Returning customer: fill the name from their phone.
  const digits = phone.replace(/\D/g, '')
  const phone10 = digits.length >= 10 ? digits.slice(-10) : null
  useEffect(() => {
    if (!phone10) return
    let alive = true
    supabase.from('customers').select('name, email').eq('phone', phone10).maybeSingle().then(({ data }) => {
      if (!alive) return
      setKnownName(data?.name ?? null)
      if (data?.name) setName((n) => n || data.name)
      if (data?.email) setEmail((e) => e || data.email)
    })
    return () => { alive = false }
  }, [phone10])

  const pkgDetails = useMemo(() => (pkgId: string, l: Lang) =>
    pkgLines.filter((pl) => pl.package_id === pkgId)
      .map((pl) => `• ${l === 'ta' && pl.description_ta ? pl.description_ta : pl.description_en}${Number(pl.qty) !== 1 ? ` × ${Number(pl.qty)}` : ''}`)
      .join('\n'), [pkgLines])

  function changeLang(next: Lang) {
    setDocLang(next)
    if (settings && terms !== null) {
      const termsFor = (l: Lang) => (l === 'ta' && settings.quotation_terms_ta ? settings.quotation_terms_ta : settings.quotation_terms_en)
      if (terms.trim() === termsFor(L).trim()) setTerms(null) // still the standard terms: follow the new language
    }
    setDirty(true)
    // Re-translate lines that came straight from the catalogue.
    // A line counts as untouched if it still reads exactly as the catalogue does.
    setLines((ls) => ls.map((l) => {
      if (l.packageId) {
        const p = packages.rows.find((x) => x.id === l.packageId)
        if (!p) return l
        const untouched = !l.edited || (l.description === nameOf(p, L) && l.details === pkgDetails(p.id, L))
        return untouched ? { ...l, description: nameOf(p, next), details: pkgDetails(p.id, next), edited: false } : l
      }
      if (l.itemId) {
        const it = items.rows.find((x) => x.id === l.itemId)
        if (!it) return l
        const untouched = !l.edited || l.description === nameOf(it, L)
        return untouched ? { ...l, description: nameOf(it, next), edited: false } : l
      }
      return l
    }))
    setEvents((es) => es.map((e) => {
      const et = eventTypes.rows.find((x) => x.name_en === e.name || x.name_ta === e.name)
      return et ? { ...e, name: nameOf(et, next) } : e
    }))
  }

  const touch = () => { setDirty(true); setError(null) }

  function addEvent(et?: EventType) {
    touch()
    setEvents((es) => [...es, { key: key(), name: et ? nameOf(et, L) : '', date: es.at(-1)?.date ?? '', start_time: '', end_time: '', venue: es.at(-1)?.venue ?? '' }])
  }
  const setEvent = (k: string, patch: Partial<EventDraft>) => { touch(); setEvents((es) => es.map((e) => (e.key === k ? { ...e, ...patch } : e))) }

  function addPackage(p: Package) {
    touch()
    setLines((ls) => [...ls, { key: key(), itemId: null, packageId: p.id, description: nameOf(p, L), details: pkgDetails(p.id, L), qty: 1, rate: p.price, edited: false, open: false }])
  }
  function addItem(itemId: string) {
    const it = items.rows.find((x) => x.id === itemId)
    if (!it) return
    touch()
    setLines((ls) => [...ls, { key: key(), itemId: it.id, packageId: null, description: nameOf(it, L), details: '', qty: 1, rate: it.price, edited: false, open: false }])
  }
  const addCustom = () => { touch(); setLines((ls) => [...ls, { key: key(), itemId: null, packageId: null, description: '', details: '', qty: 1, rate: 0, edited: true, open: false }]) }
  const setLine = (k: string, patch: Partial<LineDraft>) => { touch(); setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l))) }
  const moveLine = (i: number, d: -1 | 1) => { touch(); setLines((ls) => { const n = [...ls]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n }) }
  const markMoney = (k: string, ok: boolean) => setInvalidMoney((s) => { const n = new Set(s); if (ok) n.delete(k); else n.add(k); return n })

  const subtotal = lines.reduce((s, l) => s + Math.round(l.qty * l.rate), 0)
  const total = subtotal

  const emailOk = !email.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())

  async function save() {
    if (!emailOk) return setError(t('errBadEmail'))
    setBusy(true)
    setError(null)
    const { data, error: err } = await supabase.rpc('save_quotation', {
      p_id: id ?? null,
      p_customer: { name, phone },
      p_events: events.map((e) => ({ name: e.name, date: e.date, start_time: e.start_time, end_time: e.end_time, venue: e.venue })),
      p_lines: lines.filter((l) => l.description.trim()).map((l) => ({
        item_id: l.itemId, package_id: l.packageId, description: l.description, details: l.details, qty: l.qty, rate: l.rate, discount: 0,
      })),
      p_discount: 0,
      p_discount_label: null,
      p_language: L,
      p_valid_until: validValue || null,
      p_terms: termsValue,
      p_notes: notes,
    })
    setBusy(false)
    if (err) {
      const code = Object.keys(ERRORS).find((c) => err.message.includes(c))
      return setError(code ? t(ERRORS[code]) : t('errorGeneric', { message: err.message }))
    }
    // Keep the customer's email for sharing (quotations save name and phone only).
    if (phone10) await supabase.from('customers').update({ email: email.trim().toLowerCase() || null }).eq('phone', phone10)
    setDirty(false)
    navigate(`/quotations/${(data as { id: string }).id}`, { replace: true, state: { justSaved: true } })
  }

  if (!loaded) return error ? <Notice kind="error">{error}</Notice> : <p className="text-slate-500">{t('loading')}</p>

  const weddingItems = items.rows.filter((i) => i.active).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'wedding' ? -1 : 1))
  const canSave = !busy && invalidMoney.size === 0 && lines.some((l) => l.description.trim())

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to={isNew ? '/quotations' : `/quotations/${id}`} className="text-sm text-brand-600 hover:underline">← {t('backToQuotations')}</Link>
          <h1 className="text-2xl font-semibold">{isNew ? t('newQuotation') : `${t('editQuotation')} ${number}`}</h1>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          {t('quotationLanguage')}
          <select className="input w-auto" value={L} onChange={(e) => changeLang(e.target.value as Lang)}>
            <option value="en">English</option>
            <option value="ta">தமிழ்</option>
          </select>
        </label>
      </div>

      {/* Customer */}
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <Field label={t('customerPhone')} help={phone10 && knownName ? t('existingCustomer', { name: knownName }) : undefined}>
          {(fid) => <input id={fid} className="input" inputMode="tel" autoFocus={isNew} value={phone} onChange={(e) => { touch(); setPhone(e.target.value) }} />}
        </Field>
        <Field label={t('customerName')}>
          {(fid) => <input id={fid} className="input" value={name} onChange={(e) => { touch(); setName(e.target.value) }} />}
        </Field>
        <Field label={t('customerEmail')} optional error={emailOk ? null : t('errBadEmail')}>
          {(fid) => <input id={fid} type="email" inputMode="email" className="input" value={email} onChange={(e) => { touch(); setEmail(e.target.value) }} />}
        </Field>
      </section>

      {/* Events */}
      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 font-semibold">{t('events')}</h2>
          {eventTypes.rows.filter((e) => e.active).map((et) => (
            <button key={et.id} type="button" onClick={() => addEvent(et)}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:border-brand-600 hover:text-brand-700">
              + {nameOf(et, lang)}
            </button>
          ))}
          <button type="button" onClick={() => addEvent()} className="rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:border-brand-600">+ {t('addEvent')}</button>
        </div>
        {events.length === 0 && <p className="text-sm text-slate-500">{t('noEvents')}</p>}
        <div className="space-y-3">
          {events.map((e) => (
            <div key={e.key} className="grid gap-2 rounded-md border border-slate-200 p-3 sm:grid-cols-[1fr_10rem_6.5rem_6.5rem_auto] sm:items-end">
              <Field label={t('eventName')}>{(fid) => <input id={fid} className="input" value={e.name} onChange={(x) => setEvent(e.key, { name: x.target.value })} />}</Field>
              <Field label={t('date')}>{(fid) => <input id={fid} type="date" className="input" value={e.date} onChange={(x) => setEvent(e.key, { date: x.target.value })} />}</Field>
              <Field label={t('startTime')} optional>{(fid) => <input id={fid} type="time" className="input" value={e.start_time} onChange={(x) => setEvent(e.key, { start_time: x.target.value })} />}</Field>
              <Field label={t('endTime')} optional>{(fid) => <input id={fid} type="time" className="input" value={e.end_time} onChange={(x) => setEvent(e.key, { end_time: x.target.value })} />}</Field>
              <div className="flex justify-end sm:pb-1">
                <IconButton label={t('delete')} onClick={() => { touch(); setEvents((es) => es.filter((x) => x.key !== e.key)) }}><Trash /></IconButton>
              </div>
              <div className="sm:col-span-5">
                <Field label={t('venue')} optional>{(fid) => <input id={fid} className="input" value={e.venue} onChange={(x) => setEvent(e.key, { venue: x.target.value })} />}</Field>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Packages and items */}
      <section className="card p-5">
        <h2 className="mb-3 font-semibold">{t('itemsAndPackages')}</h2>
        <div className="mb-4 flex flex-wrap gap-2">
          {packages.rows.filter((p) => p.active).map((p) => (
            <button key={p.id} type="button" onClick={() => addPackage(p)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-left hover:border-brand-600">
              <div className="text-sm font-medium">+ {nameOf(p, lang)}</div>
              <div className="text-sm font-semibold tabular-nums text-slate-700">{formatRupees(p.price)}</div>
            </button>
          ))}
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          <select aria-label={t('addItemToQuote')} className="input max-w-sm" value="" onChange={(e) => addItem(e.target.value)}>
            <option value="">{t('addItemToQuote')}: {t('chooseItem')}</option>
            {weddingItems.map((i) => <option key={i.id} value={i.id}>{nameOf(i, lang)} · {formatRupees(i.price)}</option>)}
          </select>
          <button type="button" className="btn-secondary" onClick={addCustom}>+ {t('addCustomLine')}</button>
        </div>

        {lines.length === 0 && <p className="text-sm text-slate-500">{t('noLinesYet')}</p>}
        <div className="space-y-3">
          {lines.map((l, i) => (
            <div key={l.key} className="flex gap-2 rounded-md border border-slate-200 p-2">
              <div className="flex flex-col">
                <IconButton label={t('moveUp')} disabled={i === 0} onClick={() => moveLine(i, -1)}><ArrowUp /></IconButton>
                <IconButton label={t('moveDown')} disabled={i === lines.length - 1} onClick={() => moveLine(i, 1)}><ArrowDown /></IconButton>
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="grid gap-2 md:grid-cols-[1fr_4.5rem_9rem_7rem] md:items-center">
                  <input aria-label={t('lineDescription')} placeholder={t('lineDescription')} className="input font-medium" value={l.description}
                    onChange={(e) => setLine(l.key, { description: e.target.value, edited: true })} />
                  <div className="grid grid-cols-[4.5rem_1fr] items-center gap-2 md:contents">
                    <input aria-label={t('qty')} type="number" min={0.01} step="any" className="input tabular-nums" value={l.qty}
                      onChange={(e) => setLine(l.key, { qty: Math.max(0, Number(e.target.value)) })} />
                    <div aria-label={t('rate')}><MoneyInput value={l.rate} onChange={(v) => setLine(l.key, { rate: v })} onValidChange={(ok) => markMoney(l.key, ok)} /></div>
                    <Money paise={Math.round(l.qty * l.rate)} className="col-span-2 text-right text-sm font-semibold md:col-span-1" />
                  </div>
                </div>
                {(l.open || l.details) ? (
                  <textarea aria-label={t('lineDetails')} placeholder={t('lineDetails')} rows={Math.min(8, Math.max(2, l.details.split('\n').length))}
                    className="input py-2 text-sm" value={l.details} onChange={(e) => setLine(l.key, { details: e.target.value, edited: true })} />
                ) : (
                  <button type="button" className="text-sm text-brand-600 hover:underline" onClick={() => setLine(l.key, { open: true })}>+ {t('showDetails')}</button>
                )}
              </div>
              <IconButton label={t('delete')} onClick={() => { touch(); setLines((ls) => ls.filter((x) => x.key !== l.key)) }}><Trash /></IconButton>
            </div>
          ))}
        </div>

        <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">{t('total')}</span>
            <Money paise={total} className="text-3xl font-bold" />
          </div>
        </div>
      </section>

      {/* Terms */}
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <Field label={t('validUntil')}>
          {(fid) => <input id={fid} type="date" className="input" value={validValue} onChange={(e) => { touch(); setValidUntil(e.target.value) }} />}
        </Field>
        <div />
        <Field label={t('terms')}>
          {(fid) => <textarea id={fid} rows={5} className="input py-2 text-sm" value={termsValue} onChange={(e) => { touch(); setTerms(e.target.value) }} />}
        </Field>
        <Field label={t('internalNotes')} optional>
          {(fid) => <textarea id={fid} rows={5} className="input py-2 text-sm" value={notes} onChange={(e) => { touch(); setNotes(e.target.value) }} />}
        </Field>
      </section>

      {error && <Notice kind="error">{error}</Notice>}
      <div className="sticky bottom-14 z-10 -mx-4 flex items-center justify-between gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:rounded-lg md:border">
        <div className="text-sm text-slate-600">{t('total')}: <Money paise={total} className="text-lg font-bold text-slate-900" /></div>
        <button className="btn-primary min-w-40" disabled={!canSave} onClick={save}>{busy ? t('saving') : t('saveQuotation')}</button>
      </div>
    </div>
  )
}
