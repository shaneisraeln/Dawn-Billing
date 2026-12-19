import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Field, Modal, Money, MoneyInput, Notice } from '../../components/ui'
import { UpiQr } from '../../components/UpiQr'
import type { StringKey } from '../../i18n/strings'
import { useI18n } from '../../i18n/I18nProvider'
import { formatRupees } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { nameOf, type DiscountPreset, type Item, type ItemCategory, type Lang, type PaymentMethod, type StudioSettings } from '../../lib/types'
import { useRows } from '../../lib/useRows'

type Line = { key: string; itemId: string | null; customName?: string; qty: number; rate: number }

const ERRORS: Record<string, StringKey> = {
  customer_required: 'errCustomerRequired',
  bad_phone: 'errBadPhone',
  discount_too_big: 'errDiscountTooBig',
  bad_amount: 'errBadAmount',
  no_lines: 'errNoLines',
}

let seq = 0

export function NewCounterBill() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const items = useRows<Item>('items', ['sort_order', 'name_en'])
  const categories = useRows<ItemCategory>('item_categories')
  const methods = useRows<PaymentMethod>('payment_methods')
  const presets = useRows<DiscountPreset>('discount_presets')
  const [settings, setSettings] = useState<StudioSettings | null>(null)

  const [lines, setLines] = useState<Line[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string>('quick')
  // Started from a customer's page: ?name=&phone= fill the customer in.
  const [params] = useSearchParams()
  const [customerInput, setCustomerInput] = useState(() => params.get('phone') ?? params.get('name') ?? '')
  const [extraName, setExtraName] = useState(() => (params.get('phone') ? params.get('name') ?? '' : ''))
  const [knownCustomer, setKnownCustomer] = useState<string | null>(null)
  const [presetId, setPresetId] = useState('')
  const [billLang, setBillLang] = useState<Lang | null>(null)
  const [partial, setPartial] = useState(false)
  const [partAmount, setPartAmount] = useState(0)
  const [partOk, setPartOk] = useState(true)
  const [upiFor, setUpiFor] = useState<PaymentMethod | null>(null)
  const [other, setOther] = useState<{ name: string; rate: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const billRef = useRef<HTMLDivElement>(null)
  const totalRef = useRef<HTMLDivElement>(null)
  const [billVisible, setBillVisible] = useState(false)

  // Hide the phone's floating total once the bill itself is on screen.
  useEffect(() => {
    const el = totalRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setBillVisible(e.isIntersecting), { threshold: 0.5 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    supabase.from('studio_settings').select('*').single().then(({ data }) => setSettings(data as StudioSettings))
  }, [])

  const docLang: Lang = billLang ?? settings?.default_language ?? 'en'
  const catOrder = useMemo(() => new Map(categories.rows.map((c, i) => [c.id, i])), [categories.rows])
  // Grouped by category order, then item order, so the grid is predictable.
  const counterItems = useMemo(() => items.rows.filter((i) => i.active && i.kind === 'counter')
    .sort((a, b) => (catOrder.get(a.category_id ?? '') ?? 999) - (catOrder.get(b.category_id ?? '') ?? 999) || a.sort_order - b.sort_order), [items.rows, catOrder])
  const itemById = useMemo(() => new Map(items.rows.map((i) => [i.id, i])), [items.rows])

  const shownItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (q) return items.rows.filter((i) => i.active && (i.name_en.toLowerCase().includes(q) || i.name_ta.includes(search.trim())))
    if (category === 'quick') return counterItems.filter((i) => i.quick_tap)
    if (category === 'all') return counterItems
    return items.rows.filter((i) => i.active && i.category_id === category)
  }, [items.rows, counterItems, search, category])

  // Phone typed? Look the customer up so the parent sees who it is.
  const digits = customerInput.replace(/\D/g, '')
  const isPhone = digits.length >= 10 && /^[\d\s+-]+$/.test(customerInput.trim())
  const phone = isPhone ? digits.slice(-10) : null
  useEffect(() => {
    if (!phone) return
    let alive = true
    supabase.from('customers').select('name').eq('phone', phone).maybeSingle().then(({ data }) => {
      if (alive) setKnownCustomer(data?.name ?? null)
    })
    return () => { alive = false }
  }, [phone])

  const subtotal = lines.reduce((s, l) => s + Math.round(l.qty * l.rate), 0)
  const applicablePresets = presets.rows.filter((p) => p.active && p.applies_to !== 'wedding')
  const preset = applicablePresets.find((p) => p.id === presetId) ?? null
  const discount = !preset ? 0 : Math.min(subtotal, preset.kind === 'percent' ? Math.round((subtotal * preset.value) / 10000) : preset.value)
  const total = subtotal - discount
  const payNow = partial ? partAmount : total

  function add(item: Item) {
    setError(null)
    setLines((ls) => {
      const found = ls.find((l) => l.itemId === item.id)
      if (found) return ls.map((l) => (l === found ? { ...l, qty: l.qty + 1 } : l))
      return [...ls, { key: `l${seq++}`, itemId: item.id, qty: 1, rate: item.price }]
    })
  }
  const changeQty = (key: string, d: number) =>
    setLines((ls) => ls.flatMap((l) => (l.key !== key ? [l] : l.qty + d <= 0 ? [] : [{ ...l, qty: l.qty + d }])))
  const qtyOf = (itemId: string) => lines.find((l) => l.itemId === itemId)?.qty ?? 0
  const lineName = (l: Line) => (l.itemId ? nameOf(itemById.get(l.itemId) ?? { name_en: '?', name_ta: '' }, docLang) : l.customName ?? '')

  async function save(payment: { method: string } | null) {
    if (!lines.length) return setError(t('errNoLines'))
    setBusy(true)
    setError(null)
    const name = isPhone ? (knownCustomer ? null : extraName.trim() || null) : customerInput.trim() || null
    const { data, error: err } = await supabase.rpc('create_counter_bill', {
      p_customer: { name, phone },
      p_lines: lines.map((l) => ({ item_id: l.itemId, description: lineName(l), qty: l.qty, rate: l.rate, discount: 0 })),
      p_discount: discount,
      p_discount_label: preset ? nameOf(preset, docLang) : null,
      p_language: docLang,
      p_payment: payment ? { method: payment.method, amount: payNow } : null,
    })
    setBusy(false)
    if (err) {
      const code = Object.keys(ERRORS).find((c) => err.message.includes(c))
      return setError(code ? t(ERRORS[code]) : t('errorGeneric', { message: err.message }))
    }
    navigate(`/bills/${(data as { id: string }).id}`, { replace: true, state: { justCreated: true } })
  }

  function pay(m: PaymentMethod) {
    if (!lines.length) return setError(t('errNoLines'))
    if (partial && (!partOk || partAmount <= 0 || partAmount > total)) return setError(t('errBadAmount'))
    if (m.shows_upi_qr) setUpiFor(m)
    else save({ method: m.code })
  }

  const activeMethods = methods.rows.filter((m) => m.active)
  const tabs: { id: string; label: string }[] = [
    { id: 'quick', label: t('quickItems') },
    ...categories.rows.filter((c) => c.active).map((c) => ({ id: c.id, label: nameOf(c, lang) })),
    { id: 'all', label: t('allItems') },
  ]

  return (
    <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[1fr_400px]">
      {/* Item picker */}
      <section className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">{t('newBill')}</h1>
          <input aria-label={t('searchItems')} placeholder={t('searchItems')} className="input w-full sm:max-w-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {!search && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
            {tabs.map((tab) => (
              <button key={tab.id} type="button" onClick={() => setCategory(tab.id)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-sm font-medium ${category === tab.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
                {tab.label}
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {shownItems.map((i) => {
            const q = qtyOf(i.id)
            return (
              <button key={i.id} type="button" onClick={() => add(i)}
                className={`relative flex min-h-24 flex-col justify-between rounded-lg border p-3 text-left transition active:scale-[0.98] ${q ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-slate-200 bg-white hover:border-brand-600'}`}>
                <span className="pr-6 text-sm font-medium leading-snug">{nameOf(i, lang)}</span>
                <span className="mt-2 font-semibold tabular-nums">{formatRupees(i.price)}</span>
                {q > 0 && <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs font-bold text-white">{q}</span>}
              </button>
            )
          })}
          <button type="button" onClick={() => setOther({ name: '', rate: 0 })}
            className="flex min-h-24 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white p-3 text-sm font-medium text-slate-600 hover:border-brand-600">
            + {t('otherItem')}
          </button>
        </div>
      </section>

      {/* The bill */}
      <section ref={billRef} className="card flex min-w-0 flex-col self-start lg:sticky lg:top-20">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">{t('billItems')}</h2>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            {t('billLanguage')}
            <select className="rounded-md border border-slate-300 bg-white px-2 py-1" value={docLang} onChange={(e) => setBillLang(e.target.value as Lang)}>
              <option value="en">English</option>
              <option value="ta">தமிழ்</option>
            </select>
          </label>
        </div>

        <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
          {lines.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">{t('emptyBill')}</li>}
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-2 px-4 py-2">
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-sm font-medium">{lineName(l)}</div>
                <div className="text-xs text-slate-500 tabular-nums">{formatRupees(l.rate)}</div>
              </div>
              <div className="flex items-center rounded-md border border-slate-300">
                <button type="button" aria-label={t('removeOne')} className="h-9 w-9 text-lg font-semibold text-slate-600" onClick={() => changeQty(l.key, -1)}>−</button>
                <span className="w-7 text-center text-sm font-semibold tabular-nums">{l.qty}</span>
                <button type="button" aria-label={t('addOne')} className="h-9 w-9 text-lg font-semibold text-slate-600" onClick={() => changeQty(l.key, 1)}>+</button>
              </div>
              <Money paise={Math.round(l.qty * l.rate)} className="w-24 text-right text-sm font-semibold" />
            </li>
          ))}
        </ul>

        <div className="space-y-3 border-t border-slate-200 px-4 py-3">
          <Field label={t('customerLabel')} optional>
            {(id) => <input id={id} className="input" autoComplete="off" value={customerInput} onChange={(e) => setCustomerInput(e.target.value)} />}
          </Field>
          {phone && knownCustomer && <p className="text-sm text-green-800">{t('existingCustomer', { name: knownCustomer })}</p>}
          {phone && !knownCustomer && (
            <Field label={t('customerName')} optional>
              {(id) => <input id={id} className="input" value={extraName} onChange={(e) => setExtraName(e.target.value)} />}
            </Field>
          )}
          {applicablePresets.length > 0 && (
            <Field label={t('discount')}>
              {(id) => (
                <select id={id} className="input" value={presetId} onChange={(e) => setPresetId(e.target.value)}>
                  <option value="">{t('noDiscount')}</option>
                  {applicablePresets.map((p) => <option key={p.id} value={p.id}>{nameOf(p, lang)}</option>)}
                </select>
              )}
            </Field>
          )}
        </div>

        <div ref={totalRef} className="space-y-1 border-t border-slate-200 bg-slate-50 px-4 py-3">
          {discount > 0 && (
            <>
              <div className="flex justify-between text-sm"><span>{t('subtotal')}</span><Money paise={subtotal} /></div>
              <div className="flex justify-between text-sm text-green-800"><span>{t('discount')}</span><span className="tabular-nums">−{formatRupees(discount)}</span></div>
            </>
          )}
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">{t('total')}</span>
            <Money paise={total} className="text-3xl font-bold" />
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-200 px-4 py-3">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={partial} onChange={(e) => { setPartial(e.target.checked); setPartAmount(Math.floor(total / 2)) }} />
            {t('partPayment')}
          </label>
          {partial && (
            <Field label={t('amountPaidNow')}>{(id) => <MoneyInput id={id} value={partAmount} onChange={setPartAmount} onValidChange={setPartOk} />}</Field>
          )}
          {error && <Notice kind="error">{error}</Notice>}
          <div className="grid grid-cols-2 gap-2">
            {activeMethods.map((m, i) => (
              <button key={m.code} type="button" disabled={busy || !lines.length}
                className={`${i < 2 ? 'btn-primary min-h-14 text-base' : 'btn-secondary'} ${activeMethods.length % 2 === 1 && i === activeMethods.length - 1 ? 'col-span-2' : ''}`}
                onClick={() => pay(m)}>
                {t('paidBy', { method: nameOf(m, lang) })}
              </button>
            ))}
          </div>
          <button type="button" className="btn-secondary w-full" disabled={busy || !lines.length} onClick={() => save(null)}>{t('payLater')}</button>
        </div>
      </section>

      {/* Sticky total on phones */}
      {lines.length > 0 && !billVisible && (
        <button type="button" onClick={() => totalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
          className="fixed inset-x-3 bottom-16 z-10 flex items-center justify-between rounded-lg bg-brand-600 px-4 py-3 text-white shadow-lg lg:hidden">
          <span className="text-sm font-medium">{lines.reduce((s, l) => s + l.qty, 0)} × · {t('total')}</span>
          <span className="text-lg font-bold tabular-nums">{formatRupees(total)} ↓</span>
        </button>
      )}

      {upiFor && (
        <Modal title={`${t('scanToPay')} · ${formatRupees(payNow)}`} onClose={() => setUpiFor(null)}
          footer={<>
            <button className="btn-secondary" onClick={() => setUpiFor(null)}>{t('cancel')}</button>
            <button className="btn-primary" disabled={busy} onClick={() => save({ method: upiFor.code })}>{busy ? t('saving') : t('paymentReceived')}</button>
          </>}>
          {settings?.upi_id ? (
            <div className="flex flex-col items-center gap-3 py-2 text-center">
              <UpiQr upiId={settings.upi_id} name={settings.name} amountPaise={payNow} size={240} className="rounded-lg border border-slate-200" />
              <div className="text-3xl font-bold tabular-nums">{formatRupees(payNow)}</div>
              <div className="text-sm text-slate-600">UPI: {settings.upi_id}</div>
              <Notice kind="info">{t('upiCheckHint')}</Notice>
            </div>
          ) : (
            <Notice kind="info">{t('noUpiId')}</Notice>
          )}
          {error && <Notice kind="error">{error}</Notice>}
        </Modal>
      )}

      {other && (
        <Modal title={t('otherItem')} onClose={() => setOther(null)}
          footer={<>
            <button className="btn-secondary" onClick={() => setOther(null)}>{t('cancel')}</button>
            <button className="btn-primary" disabled={!other.name.trim() || other.rate <= 0} onClick={() => {
              setLines((ls) => [...ls, { key: `l${seq++}`, itemId: null, customName: other.name.trim(), qty: 1, rate: other.rate }])
              setOther(null)
            }}>{t('add')}</button>
          </>}>
          <Field label={t('otherItemName')}>{(id) => <input id={id} autoFocus className="input" value={other.name} onChange={(e) => setOther({ ...other, name: e.target.value })} />}</Field>
          <Field label={t('price')}>{(id) => <MoneyInput id={id} value={other.rate} onChange={(v) => setOther({ ...other, rate: v })} />}</Field>
        </Modal>
      )}
    </div>
  )
}
