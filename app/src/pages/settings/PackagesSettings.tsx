import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Badge, Checkbox, Field, IconButton, Money, MoneyInput, Notice, Trash } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { formatRupees } from '../../lib/money'
import { supabase } from '../../lib/supabase'
import { nameOf, type Package, type PackageLine } from '../../lib/types'
import { moveRow, useRows } from '../../lib/useRows'

const lineAmount = (l: Pick<PackageLine, 'qty' | 'rate'>) => Math.round(l.qty * l.rate)

export function PackagesList() {
  const { t, lang } = useI18n()
  const packages = useRows<Package>('packages', ['sort_order', 'name_en'])
  const [totals, setTotals] = useState<Map<string, number>>(new Map())
  const [showHidden, setShowHidden] = useState(false)

  useEffect(() => {
    supabase.from('package_lines').select('package_id, qty, rate').then(({ data }) => {
      const m = new Map<string, number>()
      for (const l of data ?? []) m.set(l.package_id, (m.get(l.package_id) ?? 0) + lineAmount(l))
      setTotals(m)
    })
  }, [packages.rows])

  const visible = packages.rows.filter((p) => showHidden || p.active)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox checked={showHidden} onChange={setShowHidden} label={t('showHidden')} />
        <Link to="/settings/packages/new" className="btn-primary">+ {t('addPackage')}</Link>
      </div>
      {packages.error && <Notice kind="error">{t('errorGeneric', { message: packages.error })}</Notice>}
      <div className="card divide-y divide-slate-100">
        {visible.map((p, i) => (
          <div key={p.id} className={`flex items-center gap-3 px-4 py-3 ${p.active ? '' : 'bg-slate-50 text-slate-400'}`}>
            <div className="flex flex-col">
              <IconButton label={t('moveUp')} disabled={i === 0 || !p.active}
                onClick={() => moveRow('packages', 'id', packages.rows, packages.rows.indexOf(p), -1).then(packages.reload)}><ArrowUp /></IconButton>
              <IconButton label={t('moveDown')} disabled={i === visible.length - 1 || !p.active}
                onClick={() => moveRow('packages', 'id', packages.rows, packages.rows.indexOf(p), 1).then(packages.reload)}><ArrowDown /></IconButton>
            </div>
            <Link to={`/settings/packages/${p.id}`} className="min-w-0 flex-1 hover:underline">
              <div className="font-medium">{nameOf(p, lang)}</div>
              <div className="truncate text-sm text-slate-500">{lang === 'ta' && p.description_ta ? p.description_ta : p.description_en}</div>
            </Link>
            {!p.active && <Badge tone="grey">{t('hidden')}</Badge>}
            <div className="text-right">
              <Money paise={p.price} className="font-semibold" />
              {totals.has(p.id) && totals.get(p.id) !== p.price && (
                <div className="text-xs text-slate-500 line-through"><Money paise={totals.get(p.id)!} /></div>
              )}
            </div>
          </div>
        ))}
        {!packages.loading && visible.length === 0 && <p className="px-4 py-8 text-center text-slate-500">{t('noPackages')}</p>}
      </div>
    </div>
  )
}

type Draft = Omit<Package, 'id' | 'sort_order'> & { id?: string }
type LineDraft = PackageLine & { key: string }

let keySeq = 0
const newLine = (): LineDraft => ({ key: `n${keySeq++}`, description_en: '', description_ta: '', qty: 1, rate: 0, sort_order: 0 })

export function PackageEditor() {
  const { t } = useI18n()
  const { id } = useParams()
  const navigate = useNavigate()
  const isNew = id === 'new'
  const [pkg, setPkg] = useState<Draft | null>(isNew ? { name_en: '', name_ta: '', description_en: '', description_ta: '', price: 0, active: true } : null)
  const [lines, setLines] = useState<LineDraft[]>(isNew ? [newLine()] : [])
  const [invalidMoney, setInvalidMoney] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isNew) return
    Promise.all([
      supabase.from('packages').select('*').eq('id', id!).single(),
      supabase.from('package_lines').select('*').eq('package_id', id!).order('sort_order'),
    ]).then(([p, l]) => {
      if (p.error) return setError(t('errorGeneric', { message: p.error.message }))
      setPkg(p.data as Package)
      setLines((l.data ?? []).map((x) => ({ ...(x as PackageLine), qty: Number(x.qty), key: x.id })))
    })
  }, [id, isNew, t])

  const linesTotal = useMemo(() => lines.reduce((s, l) => s + lineAmount(l), 0), [lines])

  if (!pkg) return error ? <Notice kind="error">{error}</Notice> : <p className="text-slate-500">{t('loading')}</p>

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setPkg({ ...pkg, [k]: v })
  const setLine = (key: string, patch: Partial<LineDraft>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const markMoney = (key: string, ok: boolean) => setInvalidMoney((s) => { const n = new Set(s); if (ok) n.delete(key); else n.add(key); return n })
  const move = (i: number, d: -1 | 1) => setLines((ls) => { const n = [...ls]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n })

  const filledLines = lines.filter((l) => l.description_en.trim())
  const valid = pkg.name_en.trim().length > 0 && invalidMoney.size === 0 && lines.every((l) => l.qty > 0)

  async function save() {
    if (!valid || !pkg) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('save_package', {
      pkg: { ...pkg, name_en: pkg.name_en.trim(), name_ta: pkg.name_ta.trim() },
      lines: filledLines.map((l) => ({ description_en: l.description_en.trim(), description_ta: l.description_ta.trim(), qty: l.qty, rate: l.rate })),
    })
    setBusy(false)
    if (err) return setError(t('errorGeneric', { message: err.message }))
    navigate('/settings/packages')
  }

  async function remove() {
    if (!pkg?.id || !window.confirm(t('confirmDelete'))) return
    setBusy(true)
    const { error: err } = await supabase.from('packages').delete().eq('id', pkg.id)
    setBusy(false)
    if (err) return setError(t('errorGeneric', { message: err.message }))
    navigate('/settings/packages')
  }

  return (
    <div className="space-y-5">
      <Link to="/settings/packages" className="text-sm text-brand-600 hover:underline">← {t('backToPackages')}</Link>
      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">{isNew ? t('addPackage') : t('editPackage')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('nameEn')} error={pkg.name_en.trim() ? null : t('required')}>
            {(fid) => <input id={fid} className="input" value={pkg.name_en} onChange={(e) => set('name_en', e.target.value)} />}
          </Field>
          <Field label={t('nameTa')} optional>{(fid) => <input id={fid} className="input" value={pkg.name_ta} onChange={(e) => set('name_ta', e.target.value)} />}</Field>
          <Field label={t('descriptionEn')} optional>{(fid) => <textarea id={fid} rows={2} className="input py-2" value={pkg.description_en} onChange={(e) => set('description_en', e.target.value)} />}</Field>
          <Field label={t('descriptionTa')} optional>{(fid) => <textarea id={fid} rows={2} className="input py-2" value={pkg.description_ta} onChange={(e) => set('description_ta', e.target.value)} />}</Field>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 font-semibold">{t('packageLines')}</h2>
        <div className="space-y-3">
          {lines.map((l, i) => (
            <div key={l.key} className="flex gap-2 rounded-md border border-slate-200 p-2">
              <div className="flex flex-col">
                <IconButton label={t('moveUp')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></IconButton>
                <IconButton label={t('moveDown')} disabled={i === lines.length - 1} onClick={() => move(i, 1)}><ArrowDown /></IconButton>
              </div>
              <div className="grid min-w-0 flex-1 gap-2 md:grid-cols-[1fr_5rem_9rem_7rem] md:items-center">
                <div className="space-y-2">
                  <input aria-label={t('lineDescriptionEn')} placeholder={t('lineDescriptionEn')} className="input" value={l.description_en} onChange={(e) => setLine(l.key, { description_en: e.target.value })} />
                  <input aria-label={t('lineDescriptionTa')} placeholder={t('lineDescriptionTa')} className="input" value={l.description_ta} onChange={(e) => setLine(l.key, { description_ta: e.target.value })} />
                </div>
                <div className="grid grid-cols-[4.5rem_1fr] items-center gap-2 md:contents">
                  <input aria-label={t('qty')} type="number" min={0.01} step="any" className="input tabular-nums" value={l.qty}
                    onChange={(e) => setLine(l.key, { qty: Number(e.target.value) })} />
                  <div aria-label={t('rate')}><MoneyInput value={l.rate} onChange={(v) => setLine(l.key, { rate: v })} onValidChange={(ok) => markMoney(l.key, ok)} /></div>
                  <Money paise={lineAmount(l)} className="col-span-2 text-right text-sm font-medium md:col-span-1" />
                </div>
              </div>
              <IconButton label={t('delete')} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><Trash /></IconButton>
            </div>
          ))}
        </div>
        <button type="button" className="btn-secondary mt-3" onClick={() => setLines((ls) => [...ls, newLine()])}>+ {t('addLine')}</button>

        <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600">{t('linesTotal')}</span>
            <Money paise={linesTotal} className="font-medium" />
          </div>
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
            <Field label={t('packagePrice')}>
              {(fid) => <MoneyInput id={fid} value={pkg.price} onChange={(v) => set('price', v)} onValidChange={(ok) => markMoney('price', ok)} />}
            </Field>
            <button type="button" className="btn-secondary" disabled={linesTotal === pkg.price} onClick={() => set('price', linesTotal)}>{t('useLinesTotal')}</button>
          </div>
          {pkg.price < linesTotal && (
            <Notice kind="info">{t('priceDiffers', { amount: formatRupees(linesTotal - pkg.price) })}</Notice>
          )}
          <Checkbox checked={pkg.active} onChange={(v) => set('active', v)} label={t('active')} />
        </div>
      </section>

      {error && <Notice kind="error">{error}</Notice>}
      <div className="sticky bottom-14 z-10 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:rounded-lg md:border">
        {!isNew && <button className="btn mr-auto bg-white text-red-700 hover:bg-red-50" disabled={busy} onClick={remove}>{t('delete')}</button>}
        <Link to="/settings/packages" className="btn-secondary">{t('cancel')}</Link>
        <button className="btn-primary min-w-32" disabled={busy || !valid} onClick={save}>{busy ? t('saving') : t('save')}</button>
      </div>
    </div>
  )
}
