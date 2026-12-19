import QRCode from 'qrcode'
import { useEffect, useState, type FormEvent } from 'react'
import { Field, Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { supabase } from '../../lib/supabase'
import type { StudioSettings as Settings } from '../../lib/types'
import { isValidUpiId, upiLink } from '../../lib/upi'
import { DEFAULT_QUOTATION_TEMPLATES, DEFAULT_REMINDER_TEMPLATES, DEFAULT_TEMPLATES } from '../../lib/whatsapp'

const MAX_LOGO_BYTES = 2 * 1024 * 1024

export function StudioSettings() {
  const { t } = useI18n()
  const [s, setS] = useState<Settings | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    supabase.from('studio_settings').select('*').single().then(({ data, error }) => {
      if (error) setMessage({ kind: 'error', text: t('errorGeneric', { message: error.message }) })
      else setS(data as Settings)
    })
  }, [t])

  const upiOk = !!s && (s.upi_id.trim() === '' || isValidUpiId(s.upi_id))
  const phoneOk = !!s && (s.phone.trim() === '' || /^[6-9]\d{9}$/.test(s.phone.replace(/\D/g, '').slice(-10)))

  const qrSource = s && s.upi_id && isValidUpiId(s.upi_id) ? upiLink({ upiId: s.upi_id, name: s.name, amountPaise: 100, note: 'Test' }) : null

  useEffect(() => {
    if (!qrSource) return
    QRCode.toDataURL(qrSource, { margin: 1, width: 160 }).then(setQr).catch(() => setQr(null))
  }, [qrSource])

  if (!s) return message ? <Notice kind="error">{message.text}</Notice> : <p className="text-slate-500">{t('loading')}</p>

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS({ ...s, [k]: v })

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!s || !upiOk || !phoneOk) return
    setBusy(true)
    setMessage(null)
    const { id: _id, ...fields } = s
    const { error } = await supabase.from('studio_settings').update({
      ...fields,
      name: fields.name.trim(),
      upi_id: fields.upi_id.trim(),
      phone: fields.phone.trim(),
    }).eq('id', true)
    setBusy(false)
    setMessage(error ? { kind: 'error', text: t('errorGeneric', { message: error.message }) } : { kind: 'success', text: t('saved') })
  }

  async function onLogo(file: File | undefined) {
    if (!file || !s) return
    if (file.size > MAX_LOGO_BYTES) return setMessage({ kind: 'error', text: t('logoTooBig') })
    setBusy(true)
    setMessage(null)
    const ext = file.name.split('.').pop()?.toLowerCase() ?? 'png'
    const path = `logo-${Date.now()}.${ext}`
    const { error: upErr } = await supabase.storage.from('branding').upload(path, file, { contentType: file.type })
    if (upErr) {
      setBusy(false)
      return setMessage({ kind: 'error', text: t('errorGeneric', { message: upErr.message }) })
    }
    const url = supabase.storage.from('branding').getPublicUrl(path).data.publicUrl
    const old = s.logo_url
    const { error } = await supabase.from('studio_settings').update({ logo_url: url }).eq('id', true)
    if (!error && old) await removeStoredLogo(old)
    setBusy(false)
    if (error) return setMessage({ kind: 'error', text: t('errorGeneric', { message: error.message }) })
    setS({ ...s, logo_url: url })
    setMessage({ kind: 'success', text: t('saved') })
  }

  async function onRemoveLogo() {
    if (!s?.logo_url) return
    setBusy(true)
    const { error } = await supabase.from('studio_settings').update({ logo_url: null }).eq('id', true)
    if (!error) await removeStoredLogo(s.logo_url)
    setBusy(false)
    if (error) return setMessage({ kind: 'error', text: t('errorGeneric', { message: error.message }) })
    setS({ ...s, logo_url: null })
  }

  return (
    <form onSubmit={onSave} className="space-y-5">
      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">{t('studioDetails')}</h2>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
            {s.logo_url ? <img src={s.logo_url} alt={t('logo')} className="h-full w-full object-contain" /> : <span className="text-xs text-slate-400">{t('logo')}</span>}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <label className={`btn-secondary cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
                {s.logo_url ? t('changeLogo') : t('uploadLogo')}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only"
                  onChange={(e) => { onLogo(e.target.files?.[0]); e.target.value = '' }} />
              </label>
              {s.logo_url && <button type="button" className="btn-secondary" disabled={busy} onClick={onRemoveLogo}>{t('removeLogo')}</button>}
            </div>
            <p className="text-xs text-slate-500">{t('logoHelp')}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('studioName')}>{(id) => <input id={id} className="input" value={s.name} onChange={(e) => set('name', e.target.value)} />}</Field>
          <Field label={t('phone')} error={phoneOk ? null : t('phoneInvalid')}>
            {(id) => <input id={id} className="input" inputMode="tel" value={s.phone} onChange={(e) => set('phone', e.target.value)} />}
          </Field>
        </div>
        <Field label={t('address')}>{(id) => <textarea id={id} rows={2} className="input py-2" value={s.address} onChange={(e) => set('address', e.target.value)} />}</Field>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <Field label={t('upiId')} help={t('upiIdHelp')} error={upiOk ? null : t('upiIdInvalid')}>
            {(id) => <input id={id} className="input" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={s.upi_id} onChange={(e) => set('upi_id', e.target.value)} />}
          </Field>
          {qr && qrSource && (
            <figure className="text-center">
              <img src={qr} alt={t('upiPreview')} className="mx-auto h-32 w-32 rounded border border-slate-200" />
              <figcaption className="mt-1 max-w-40 text-xs text-slate-500">{t('upiPreview')}<br />{t('upiPreviewHelp')}</figcaption>
            </figure>
          )}
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">{t('documentDefaults')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('defaultLanguage')}>
            {(id) => (
              <select id={id} className="input" value={s.default_language} onChange={(e) => set('default_language', e.target.value as 'en' | 'ta')}>
                <option value="en">English</option>
                <option value="ta">தமிழ்</option>
              </select>
            )}
          </Field>
          <Field label={t('quotationValidDays')}>
            {(id) => <input id={id} type="number" min={1} max={365} className="input" value={s.quotation_valid_days}
              onChange={(e) => set('quotation_valid_days', Math.min(365, Math.max(1, Number(e.target.value) || 1)))} />}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('termsEn')}>{(id) => <textarea id={id} rows={5} className="input py-2" value={s.quotation_terms_en} onChange={(e) => set('quotation_terms_en', e.target.value)} />}</Field>
          <Field label={t('termsTa')}>{(id) => <textarea id={id} rows={5} className="input py-2" value={s.quotation_terms_ta} onChange={(e) => set('quotation_terms_ta', e.target.value)} />}</Field>
          <Field label={t('footerEn')}>{(id) => <input id={id} className="input" value={s.footer_note_en} onChange={(e) => set('footer_note_en', e.target.value)} />}</Field>
          <Field label={t('footerTa')}>{(id) => <input id={id} className="input" value={s.footer_note_ta} onChange={(e) => set('footer_note_ta', e.target.value)} />}</Field>
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="font-semibold">{t('whatsappMessages')}</h2>
        <p className="text-sm text-slate-600">{t('whatsappHelp')}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {(['bill', 'quotation', 'reminder'] as const).flatMap((kind) => (['en', 'ta'] as const).map((l) => {
            const key = `${kind}_${l}` as const
            const labels = { bill: ['whatsappBillEn', 'whatsappBillTa'], quotation: ['whatsappQuotationEn', 'whatsappQuotationTa'], reminder: ['whatsappReminderEn', 'whatsappReminderTa'] } as const
            const label = t(labels[kind][l === 'en' ? 0 : 1])
            const placeholder = { bill: DEFAULT_TEMPLATES, quotation: DEFAULT_QUOTATION_TEMPLATES, reminder: DEFAULT_REMINDER_TEMPLATES }[kind][l]
            return (
              <Field key={key} label={label} optional>
                {(id) => (
                  <textarea id={id} rows={5} className="input py-2" placeholder={placeholder}
                    value={s.whatsapp_templates?.[key] ?? ''}
                    onChange={(e) => set('whatsapp_templates', { ...s.whatsapp_templates, [key]: e.target.value })} />
                )}
              </Field>
            )
          }))}
        </div>
      </section>

      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      <div className="sticky bottom-14 z-10 -mx-4 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:bottom-0 md:mx-0 md:rounded-lg md:border">
        <button className="btn-primary min-w-32" disabled={busy || !upiOk || !phoneOk}>{busy ? t('saving') : t('save')}</button>
      </div>
    </form>
  )
}

async function removeStoredLogo(url: string) {
  const marker = '/storage/v1/object/public/branding/'
  const i = url.indexOf(marker)
  if (i >= 0) await supabase.storage.from('branding').remove([url.slice(i + marker.length)])
}
