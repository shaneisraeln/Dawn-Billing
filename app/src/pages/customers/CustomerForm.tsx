import { useState } from 'react'
import { Field, Modal, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { supabase } from '../../lib/supabase'

export type CustomerDraft = { id?: string; name: string; phone: string | null; email: string | null; address: string | null; notes: string | null }

/** Add or edit a customer. Phone is optional but must be 10 digits and unique. */
export function CustomerForm({ initial, onClose, onSaved }: {
  initial: CustomerDraft
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const { t } = useI18n()
  const [f, setF] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const digits = (f.phone ?? '').replace(/\D/g, '')
  const phoneOk = digits.length === 0 || digits.length >= 10
  const emailOk = !(f.email ?? '').trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((f.email ?? '').trim())
  const valid = f.name.trim().length > 0 && phoneOk && emailOk

  async function save() {
    setBusy(true)
    setError(null)
    const row = {
      name: f.name.trim(),
      phone: digits ? digits.slice(-10) : null,
      email: f.email?.trim().toLowerCase() || null,
      address: f.address?.trim() || null,
      notes: f.notes?.trim() || null,
    }
    const res = f.id
      ? await supabase.from('customers').update(row).eq('id', f.id).select('id').single()
      : await supabase.from('customers').insert(row).select('id').single()
    setBusy(false)
    if (res.error) {
      return setError(res.error.code === '23505' ? t('errPhoneTaken') : t('errorGeneric', { message: res.error.message }))
    }
    onSaved(res.data.id)
  }

  return (
    <Modal title={f.id ? t('editCustomer') : t('addCustomer')} onClose={onClose}
      footer={<>
        <button className="btn-secondary" onClick={onClose}>{t('cancel')}</button>
        <button className="btn-primary" disabled={busy || !valid} onClick={save}>{busy ? t('saving') : t('save')}</button>
      </>}>
      <Field label={t('customerName')} error={f.name.trim() ? null : t('required')}>
        {(id) => <input id={id} className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}
      </Field>
      <Field label={t('phone')} optional error={phoneOk ? null : t('errBadPhone')}>
        {(id) => <input id={id} className="input" inputMode="tel" value={f.phone ?? ''} onChange={(e) => setF({ ...f, phone: e.target.value })} />}
      </Field>
      <Field label={t('customerEmail')} optional error={emailOk ? null : t('errBadEmail')}>
        {(id) => <input id={id} type="email" inputMode="email" className="input" value={f.email ?? ''} onChange={(e) => setF({ ...f, email: e.target.value })} />}
      </Field>
      <Field label={t('address')} optional>
        {(id) => <textarea id={id} rows={2} className="input py-2" value={f.address ?? ''} onChange={(e) => setF({ ...f, address: e.target.value })} />}
      </Field>
      <Field label={t('notes')} optional>
        {(id) => <textarea id={id} rows={2} className="input py-2" value={f.notes ?? ''} onChange={(e) => setF({ ...f, notes: e.target.value })} />}
      </Field>
      {error && <Notice kind="error">{error}</Notice>}
    </Modal>
  )
}
