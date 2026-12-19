import { useMemo, useState } from 'react'
import { Badge, Checkbox, Field, IconButton, Modal, Money, MoneyInput, Notice, Pencil } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { supabase } from '../../lib/supabase'
import { nameOf, type Item, type ItemCategory } from '../../lib/types'
import { useRows } from '../../lib/useRows'

const EMPTY: Omit<Item, 'id'> = {
  name_en: '', name_ta: '', category_id: null, price: 0, kind: 'counter', quick_tap: false,
  unit: '', description: '', sort_order: 0, active: true,
}

export function ItemsSettings() {
  const { t, lang } = useI18n()
  const items = useRows<Item>('items', ['sort_order', 'name_en'])
  const categories = useRows<ItemCategory>('item_categories')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [showHidden, setShowHidden] = useState(false)
  const [editing, setEditing] = useState<Partial<Item> | null>(null)

  const catName = useMemo(() => {
    const map = new Map(categories.rows.map((c) => [c.id, nameOf(c, lang)]))
    return (id: string | null) => (id ? map.get(id) ?? '' : '')
  }, [categories.rows, lang])

  const catOrder = useMemo(() => new Map(categories.rows.map((c, i) => [c.id, i])), [categories.rows])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.rows
      .filter((i) => showHidden || i.active)
      .filter((i) => categoryFilter === 'all' || (categoryFilter === 'none' ? !i.category_id : i.category_id === categoryFilter))
      .filter((i) => !q || i.name_en.toLowerCase().includes(q) || i.name_ta.includes(q))
      .sort((a, b) =>
        (catOrder.get(a.category_id ?? '') ?? 999) - (catOrder.get(b.category_id ?? '') ?? 999) || a.sort_order - b.sort_order)
  }, [items.rows, search, categoryFilter, showHidden, catOrder])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <label className="label" htmlFor="item-search">{t('search')}</label>
          <input id="item-search" className="input" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="w-full sm:w-56">
          <label className="label" htmlFor="item-cat">{t('category')}</label>
          <select id="item-cat" className="input" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">{t('all')}</option>
            {categories.rows.map((c) => <option key={c.id} value={c.id}>{nameOf(c, lang)}{c.active ? '' : ` (${t('hidden')})`}</option>)}
            <option value="none">{t('noCategory')}</option>
          </select>
        </div>
        <Checkbox checked={showHidden} onChange={setShowHidden} label={t('showHidden')} />
        <button className="btn-primary" onClick={() => setEditing({ ...EMPTY, category_id: categoryFilter === 'all' || categoryFilter === 'none' ? null : categoryFilter })}>+ {t('addItem')}</button>
      </div>

      {items.error && <Notice kind="error">{t('errorGeneric', { message: items.error })}</Notice>}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">{t('items')}</th>
              <th className="px-4 py-3 font-medium">{t('category')}</th>
              <th className="px-4 py-3 font-medium">{t('itemKind')}</th>
              <th className="px-4 py-3 text-right font-medium">{t('price')}</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visible.map((i) => (
              <tr key={i.id} className={i.active ? '' : 'bg-slate-50 text-slate-400'}>
                <td className="px-4 py-3">
                  <div className="font-medium">{i.name_en}</div>
                  {i.name_ta && <div className="text-slate-500">{i.name_ta}</div>}
                </td>
                <td className="px-4 py-3">{catName(i.category_id)}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={i.kind === 'counter' ? 'blue' : 'amber'}>{i.kind === 'counter' ? t('kindCounter') : t('kindWedding')}</Badge>
                    {i.quick_tap && <Badge tone="green">{t('quickTapShort')}</Badge>}
                    {!i.active && <Badge tone="grey">{t('hidden')}</Badge>}
                  </div>
                </td>
                <td className="px-4 py-3 text-right font-medium">
                  <Money paise={i.price} />{i.unit && <span className="font-normal text-slate-500"> / {i.unit}</span>}
                </td>
                <td className="px-2 py-3 text-right">
                  <IconButton label={t('edit')} onClick={() => setEditing(i)}><Pencil /></IconButton>
                </td>
              </tr>
            ))}
            {!items.loading && visible.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">{t('noItems')}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <ItemForm initial={editing} categories={categories.rows}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); items.reload() }} />
      )}
    </div>
  )
}

function ItemForm({ initial, categories, onClose, onSaved }: {
  initial: Partial<Item>
  categories: ItemCategory[]
  onClose: () => void
  onSaved: () => void
}) {
  const { t, lang } = useI18n()
  const [f, setF] = useState<Partial<Item>>(initial)
  const [priceOk, setPriceOk] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof Item>(k: K, v: Item[K]) => setF((x) => ({ ...x, [k]: v }))
  const isNew = !f.id
  const valid = (f.name_en ?? '').trim().length > 0 && priceOk

  async function save() {
    if (!valid) return
    setBusy(true)
    setError(null)
    const row = {
      name_en: f.name_en!.trim(), name_ta: (f.name_ta ?? '').trim(), category_id: f.category_id || null,
      price: f.price ?? 0, kind: f.kind ?? 'counter', quick_tap: !!f.quick_tap, unit: (f.unit ?? '').trim(),
      description: (f.description ?? '').trim(), active: f.active ?? true,
    }
    const { error: err } = isNew
      ? await supabase.from('items').insert({ ...row, sort_order: 1000 })
      : await supabase.from('items').update(row).eq('id', f.id!)
    setBusy(false)
    if (err) return setError(t('errorGeneric', { message: err.message }))
    onSaved()
  }

  async function remove() {
    if (!f.id || !window.confirm(t('confirmDelete'))) return
    setBusy(true)
    const { error: err } = await supabase.from('items').delete().eq('id', f.id)
    setBusy(false)
    if (err) return setError(t('errorGeneric', { message: err.message }))
    onSaved()
  }

  return (
    <Modal title={isNew ? t('addItem') : t('editItem')} onClose={onClose}
      footer={<>
        {!isNew && <button className="btn mr-auto text-red-700 hover:bg-red-50" disabled={busy} onClick={remove}>{t('delete')}</button>}
        <button className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
        <button className="btn-primary" disabled={busy || !valid} onClick={save}>{busy ? t('saving') : t('save')}</button>
      </>}>
      <Field label={t('nameEn')} error={(f.name_en ?? '').trim() ? null : t('required')}>
        {(id) => <input id={id} className="input" autoFocus value={f.name_en ?? ''} onChange={(e) => set('name_en', e.target.value)} />}
      </Field>
      <Field label={t('nameTa')} optional>{(id) => <input id={id} className="input" value={f.name_ta ?? ''} onChange={(e) => set('name_ta', e.target.value)} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('price')}>{(id) => <MoneyInput id={id} value={f.price ?? 0} onChange={(v) => set('price', v)} onValidChange={setPriceOk} />}</Field>
        <Field label={t('unit')} help={t('unitHelp')} optional>{(id) => <input id={id} className="input" value={f.unit ?? ''} onChange={(e) => set('unit', e.target.value)} />}</Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('category')}>
          {(id) => (
            <select id={id} className="input" value={f.category_id ?? ''} onChange={(e) => set('category_id', e.target.value || null)}>
              <option value="">{t('noCategory')}</option>
              {categories.filter((c) => c.active || c.id === f.category_id).map((c) => <option key={c.id} value={c.id}>{nameOf(c, lang)}</option>)}
            </select>
          )}
        </Field>
        <Field label={t('itemKind')}>
          {(id) => (
            <select id={id} className="input" value={f.kind ?? 'counter'} onChange={(e) => set('kind', e.target.value as Item['kind'])}>
              <option value="counter">{t('kindCounter')}</option>
              <option value="wedding">{t('kindWedding')}</option>
            </select>
          )}
        </Field>
      </div>
      <div className="flex flex-wrap gap-x-6">
        <Checkbox checked={!!f.quick_tap} onChange={(v) => set('quick_tap', v)} label={t('quickTap')} />
        <Checkbox checked={f.active ?? true} onChange={(v) => set('active', v)} label={t('active')} />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
    </Modal>
  )
}
