import { useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { LanguageToggle } from '../../components/LanguageToggle'
import { Notice } from '../../components/ui'
import { useI18n } from '../../i18n/I18nProvider'
import { downloadBackup, lastBackupAt } from '../../lib/backup'
import { formatDate } from '../../lib/document'
import { getMailApp, setMailApp, type MailApp } from '../../lib/mail'

export function AccountSettings() {
  const { t, lang } = useI18n()
  const { session, member, signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const [backupMsg, setBackupMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [last, setLast] = useState(lastBackupAt)
  const [mailApp, setMailAppState] = useState<MailApp>(getMailApp)

  async function backup() {
    setBackupBusy(true)
    setBackupMsg(null)
    try {
      const counts = await downloadBackup()
      setLast(lastBackupAt())
      setBackupMsg({ kind: 'success', text: t('backupDone', { bills: String(counts.bills), customers: String(counts.customers) }) })
    } catch (e) {
      setBackupMsg({ kind: 'error', text: t('errorGeneric', { message: e instanceof Error ? e.message : String(e) }) })
    }
    setBackupBusy(false)
  }

  async function signOutEverywhere() {
    if (!window.confirm(t('confirmSignOutAll'))) return
    setBusy(true)
    await signOut('global')
  }

  return (
    <div className="space-y-5">

      <section className="card p-5">
        <h2 className="mb-3 font-semibold">{t('language')}</h2>
        <LanguageToggle />
      </section>

      <section className="card p-5">
        <h2 className="mb-3 font-semibold">{t('account')}</h2>
        <p className="mb-4 text-sm text-slate-600">
          {t('signedInAs')}: <span className="font-medium text-slate-900">{member?.name}</span> ({session?.user.email})
        </p>
        <div className="flex flex-wrap gap-3">
          <button className="btn-secondary" disabled={busy} onClick={() => signOut()}>{t('signOut')}</button>
          <button className="btn border border-red-300 bg-white text-red-700 hover:bg-red-50" disabled={busy} onClick={signOutEverywhere}>
            {t('signOutAll')}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">{t('signOutAllHelp')}</p>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">{t('mailApp')}</h2>
        <p className="text-sm text-slate-600">{t('mailAppHelp')}</p>
        <select aria-label={t('mailApp')} className="input max-w-sm" value={mailApp}
          onChange={(e) => { const v = e.target.value as MailApp; setMailApp(v); setMailAppState(v) }}>
          <option value="auto">{t('mailAuto')}</option>
          <option value="gmail">{t('mailGmail')}</option>
          <option value="outlook">{t('mailOutlook')}</option>
          <option value="device">{t('mailDevice')}</option>
        </select>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">{t('backup')}</h2>
        <p className="text-sm text-slate-600">{t('backupHelp')}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={backupBusy} onClick={backup}>{backupBusy ? t('loading') : t('downloadBackup')}</button>
          <span className="text-sm text-slate-500">
            {t('lastBackup')}: {last ? formatDate(last.slice(0, 10), lang) : t('never')}
          </span>
        </div>
        {backupMsg && <Notice kind={backupMsg.kind}>{backupMsg.text}</Notice>}
      </section>
    </div>
  )
}
