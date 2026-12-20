import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Badge, Checkbox, Field, IconButton, Modal, Notice, Pencil } from '../../components/ui'
import type { StringKey } from '../../i18n/strings'
import { useI18n } from '../../i18n/I18nProvider'
import { supabase } from '../../lib/supabase'
import { nameOf, type EventType, type ItemCategory, type Named } from '../../lib/types'
import { moveRow, useRows } from '../../lib/useRows'

/**
 * One generic editor for every "list of options" table.
 * To add a new customizable list later: create the table (name_en, name_ta,
 * sort_order, active + its own fields), then add one <OptionList> below.
 */
type Row = Named & Record<string, unknown>

type ExtraField<R> = {
  render: (draft: Partial<R>, set: (patch: Partial<R>) => void, setValid: (ok: boolean) => void) => ReactNode
}

type ListConfig<R extends Row> = {
  table: string
  keyColumn: keyof R & string
  title: StringKey
  addLabel: StringKey
  empty: Partial<R>
  extraFields?: ExtraField<R>[]
  badges?: (row: R) => ReactNode
  /** Build columns for insert (e.g. generate a code). */
  beforeInsert?: (draft: Partial<R>, rows: R[]) => Partial<R>
  /** Columns that may not be changed after creation. */
  immutable?: (keyof R & string)[]
  allowDelete?: boolean
  /** Extra validity check for the whole draft. */
  validate?: (draft: Partial<R>) => boolean
}

function OptionList<R extends Row>({ cfg }: { cfg: ListConfig<R> }) {
  const { t, lang } = useI18n()
  const list = useRows<R>(cfg.table, ['sort_order', 'name_en'])
  const [editing, setEditing] = useState<Partial<R> | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function move(i: number, d: -1 | 1) {
    const err = await moveRow(cfg.table, cfg.keyColumn, list.rows, i, d)
    if (err) setError(t('errorGeneric', { message: err.message }))
    list.reload()
  }

  return (
    <section className="card">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="font-semibold">{t(cfg.title)}</h2>
        <button className="btn-secondary shrink-0" onClick={() => setEditing({ ...cfg.empty })}>+ {t(cfg.addLabel)}</button>
      </div>
      {(error || list.error) && <div className="p-3"><Notice kind="error">{error ?? t('errorGeneric', { message: list.error! })}</Notice></div>}
      <ul className="divide-y divide-slate-100">
        {list.rows.map((r, i) => (
          <li key={String(r[cfg.keyColumn])} className={`flex items-center gap-2 px-2 py-1.5 ${r.active ? '' : 'bg-slate-50 text-slate-400'}`}>
            <IconButton label={t('moveUp')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></IconButton>
            <IconButton label={t('moveDown')} disabled={i === list.rows.length - 1} onClick={() => move(i, 1)}><ArrowDown /></IconButton>
            <div className="min-w-0 flex-1 px-1">
              <div className="font-medium">{nameOf(r, lang)}</div>
              {r.name_ta && <div className="text-sm text-slate-500">{lang === 'ta' ? r.name_en : r.name_ta}</div>}
            </div>
            <div className="flex flex-wrap justify-end gap-1">
              {cfg.badges?.(r)}
              {!r.active && <Badge tone="grey">{t('hidden')}</Badge>}
            </div>
            <IconButton label={t('edit')} onClick={() => setEditing(r)}><Pencil /></IconButton>
          </li>
        ))}
      </ul>
      {editing && (
        <OptionForm cfg={cfg} initial={editing} rows={list.rows}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload() }} />
      )}
    </section>
  )
}

function OptionForm<R extends Row>({ cfg, initial, rows, onClose, onSaved }: {
  cfg: ListConfig<R>
  initial: Partial<R>
  rows: R[]
  onClose: () => void
  onSaved: () => void
}) {
  const { t } = useI18n()
  const [d, setD] = useState<Partial<R>>(initial)
  const [invalid, setInvalid] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isNew = initial[cfg.keyColumn] === undefined
  const set = (patch: Partial<R>) => setD((x) => ({ ...x, ...patch }))
  const valid = (d.name_en ?? '').trim().length > 0 && invalid.size === 0 && (cfg.validate?.(d) ?? true)

  async function save() {
    if (!valid) return
    setBusy(true)
    setError(null)
    const { created_at: _c, updated_at: _u, created_by: _b, ...rest } = d as Record<string, unknown>
    let row: Record<string, unknown> = { ...rest, name_en: (d.name_en ?? '').trim(), name_ta: (d.name_ta ?? '').trim() }
    let res
    if (isNew) {
      row = { ...row, ...(cfg.beforeInsert?.(d, rows) ?? {}), sort_order: Math.max(-1, ...rows.map((r) => r.sort_order)) + 1 }
      res = await supabase.from(cfg.table).insert(row)
    } else {
      for (const k of [cfg.keyColumn, ...(cfg.immutable ?? [])]) delete row[k]
      res = await supabase.from(cfg.table).update(row).eq(String(cfg.keyColumn), initial[cfg.keyColumn] as string)
    }
    setBusy(false)
    if (res.error) return setError(t('errorGeneric', { message: res.error.message }))
    onSaved()
  }

  async function remove() {
    if (!window.confirm(t('confirmDelete'))) return
    setBusy(true)
    const { error: err } = await supabase.from(cfg.table).delete().eq(String(cfg.keyColumn), initial[cfg.keyColumn] as string)
    setBusy(false)
    if (err) return setError(t('errorGeneric', { message: err.message }))
    onSaved()
  }

  return (
    <Modal title={t(isNew ? cfg.addLabel : cfg.title)} onClose={onClose}
      footer={<>
        {!isNew && cfg.allowDelete !== false && <button className="btn mr-auto text-red-700 hover:bg-red-50" disabled={busy} onClick={remove}>{t('delete')}</button>}
        <button className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
        <button className="btn-primary" disabled={busy || !valid} onClick={save}>{busy ? t('saving') : t('save')}</button>
      </>}>
      <Field label={t('nameEn')} error={(d.name_en ?? '').trim() ? null : t('required')}>
        {(id) => <input id={id} className="input" autoFocus value={d.name_en ?? ''} onChange={(e) => set({ name_en: e.target.value } as Partial<R>)} />}
      </Field>
      <Field label={t('nameTa')} optional>
        {(id) => <input id={id} className="input" value={d.name_ta ?? ''} onChange={(e) => set({ name_ta: e.target.value } as Partial<R>)} />}
      </Field>
      {cfg.extraFields?.map((f, i) => (
        <div key={i}>{f.render(d, set, (ok) => setInvalid((s) => { const n = new Set(s); if (ok) n.delete(i); else n.add(i); return n }))}</div>
      ))}
      <Checkbox checked={d.active ?? true} onChange={(v) => set({ active: v } as Partial<R>)} label={t('active')} />
      {error && <Notice kind="error">{error}</Notice>}
    </Modal>
  )
}

export function OptionsSettings() {
  const { t } = useI18n()

  const categories: ListConfig<ItemCategory & Row> = {
    table: 'item_categories', keyColumn: 'id', title: 'categories', addLabel: 'addCategory',
    empty: { name_en: '', name_ta: '', active: true },
  }

  const eventTypes: ListConfig<EventType & Row> = {
    table: 'event_types', keyColumn: 'id', title: 'eventTypes', addLabel: 'addEventType',
    empty: { name_en: '', name_ta: '', active: true },
  }

  return (
    <div className="space-y-5">
      <Notice kind="info">{t('optionsHelp')}</Notice>
      <div className="grid gap-5 xl:grid-cols-2">
        <OptionList cfg={categories} />
        <OptionList cfg={eventTypes} />
      </div>
    </div>
  )
}
