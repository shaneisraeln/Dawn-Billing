import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { LanguageToggle } from '../components/LanguageToggle'
import { useI18n } from '../i18n/I18nProvider'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthProvider'
import { SignInForm } from './SignInForm'

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n()
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-4">
      <div className="mb-6 flex w-full max-w-sm items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <span className="text-lg font-semibold">{t('appName')}</span>
        </div>
        <LanguageToggle />
      </div>
      <div className="card w-full max-w-sm p-6">
        <h1 className="mb-5 text-xl font-semibold">{title}</h1>
        {children}
      </div>
    </div>
  )
}

export function SignInPage() {
  const { t } = useI18n()
  const { status } = useAuth()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  if (status === 'member' || status === 'notMember') return <Navigate to={from} replace />
  return (
    <AuthCard title={t('signIn')}>
      <SignInForm />
    </AuthCard>
  )
}

export function ForgotPasswordPage() {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    // Always show the same message, whether or not the email exists.
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
    setBusy(false)
    setSent(true)
  }

  return (
    <AuthCard title={t('resetTitle')}>
      {sent ? (
        <p className="rounded-md bg-green-50 p-3 text-sm text-green-900">{t('resetSent')}</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <p className="text-sm text-slate-600">{t('resetHelp')}</p>
          <div>
            <label htmlFor="email" className="label">{t('email')}</label>
            <input id="email" type="email" autoComplete="username" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button className="btn-primary w-full" disabled={busy || !email}>{t('sendResetLink')}</button>
        </form>
      )}
      <div className="mt-4 text-center">
        <Link to="/sign-in" className="text-sm text-brand-600 hover:underline">{t('backToSignIn')}</Link>
      </div>
    </AuthCard>
  )
}

function isStrongPassword(p: string) {
  return p.length >= 10 && /[a-z]/i.test(p) && /\d/.test(p)
}

export function ResetPasswordPage() {
  const { t } = useI18n()
  const { session, status } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [linkChecked, setLinkChecked] = useState(false)

  // Give Supabase a moment to read the recovery token from the URL.
  useEffect(() => {
    const id = setTimeout(() => setLinkChecked(true), 1500)
    return () => clearTimeout(id)
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!isStrongPassword(password)) return setError(t('passwordRules'))
    if (password !== confirm) return setError(t('passwordsDontMatch'))
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (err) return setError(err.message)
    navigate('/', { replace: true })
  }

  if (!session && (linkChecked || status === 'signedOut') && status !== 'loading') {
    return (
      <AuthCard title={t('resetTitle')}>
        <p className="rounded-md bg-red-50 p-3 text-sm text-red-800">{t('resetLinkInvalid')}</p>
        <div className="mt-4 text-center">
          <Link to="/forgot-password" className="text-sm text-brand-600 hover:underline">{t('sendResetLink')}</Link>
        </div>
      </AuthCard>
    )
  }

  return (
    <AuthCard title={t('resetTitle')}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="new" className="label">{t('newPassword')}</label>
          <input id="new" type="password" autoComplete="new-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="mt-1 text-xs text-slate-500">{t('passwordRules')}</p>
        </div>
        <div>
          <label htmlFor="confirm" className="label">{t('confirmPassword')}</label>
          <input id="confirm" type="password" autoComplete="new-password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <button className="btn-primary w-full" disabled={busy || !session}>{t('savePassword')}</button>
      </form>
    </AuthCard>
  )
}

function FullScreenMessage({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center p-4 text-slate-600">{children}</div>
}

/** Guards every app page (PRD §9). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const { status, lastEmail, signOut } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullScreenMessage>{t('loading')}</FullScreenMessage>
  if (status === 'signedOut') return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />
  if (status === 'notMember') {
    return (
      <AuthCard title={t('notAllowedTitle')}>
        <p className="mb-4 text-sm text-slate-600">{t('notAllowedBody')}</p>
        <button className="btn-primary w-full" onClick={() => signOut()}>{t('signOut')}</button>
      </AuthCard>
    )
  }

  return (
    <>
      {/* Keep the page mounted so unsaved work survives an expired session. */}
      <div aria-hidden={status === 'expired'} inert={status === 'expired'}>{children}</div>
      {status === 'expired' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="card w-full max-w-sm p-6" role="dialog" aria-modal="true" aria-labelledby="expired-title">
            <h2 id="expired-title" className="mb-2 text-lg font-semibold">{t('signIn')}</h2>
            <p className="mb-4 text-sm text-slate-600">{t('sessionExpired')}</p>
            <SignInForm defaultEmail={lastEmail} />
          </div>
        </div>
      )}
    </>
  )
}
