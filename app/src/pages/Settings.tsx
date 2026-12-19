import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { LanguageToggle } from '../components/LanguageToggle'
import { useI18n } from '../i18n/I18nProvider'

// M0: account section only. Studio details, items and packages come in M1.
export function Settings() {
  const { t } = useI18n()
  const { session, member, signOut } = useAuth()
  const [busy, setBusy] = useState(false)

  async function signOutEverywhere() {
    if (!window.confirm(t('confirmSignOutAll'))) return
    setBusy(true)
    await signOut('global')
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">{t('navSettings')}</h1>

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
    </div>
  )
}
