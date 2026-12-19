import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n/I18nProvider'
import { supabase } from '../lib/supabase'

// Client-side slow-down on top of Supabase's server rate limit (PRD §9):
// after 5 wrong tries, wait 60 seconds.
const MAX_FAILS = 5
const LOCK_SECONDS = 60
const FAILS_KEY = 'dawn.signin.fails'
const LOCK_KEY = 'dawn.signin.lockedUntil'

function lockedSecondsLeft() {
  const until = Number(localStorage.getItem(LOCK_KEY) ?? 0)
  return Math.max(0, Math.ceil((until - Date.now()) / 1000))
}

export function SignInForm({ defaultEmail = '' }: { defaultEmail?: string }) {
  const { t } = useI18n()
  const [email, setEmail] = useState(defaultEmail)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wait, setWait] = useState(lockedSecondsLeft)

  useEffect(() => {
    if (wait <= 0) return
    const id = setInterval(() => setWait(lockedSecondsLeft()), 1000)
    return () => clearInterval(id)
  }, [wait])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (lockedSecondsLeft() > 0) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (!err) {
      localStorage.removeItem(FAILS_KEY)
      localStorage.removeItem(LOCK_KEY)
      return // AuthProvider picks up the new session
    }
    if (err.status === 429) {
      localStorage.setItem(LOCK_KEY, String(Date.now() + LOCK_SECONDS * 1000))
      setWait(LOCK_SECONDS)
      return
    }
    if (!err.status || err.name === 'AuthRetryableFetchError') {
      setError(t('networkError'))
      return
    }
    const fails = Number(localStorage.getItem(FAILS_KEY) ?? 0) + 1
    localStorage.setItem(FAILS_KEY, String(fails))
    if (fails >= MAX_FAILS) {
      localStorage.setItem(FAILS_KEY, '0')
      localStorage.setItem(LOCK_KEY, String(Date.now() + LOCK_SECONDS * 1000))
      setWait(LOCK_SECONDS)
    }
    setError(t('wrongCredentials'))
    setPassword('')
  }

  const locked = wait > 0

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="email" className="label">{t('email')}</label>
        <input id="email" type="email" autoComplete="username" required className="input"
          value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label htmlFor="password" className="label">{t('password')}</label>
        <div className="flex gap-2">
          <input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required className="input"
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" className="btn-secondary shrink-0" onClick={() => setShowPassword((s) => !s)}>
            {showPassword ? t('hidePassword') : t('showPassword')}
          </button>
        </div>
      </div>

      {locked && <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{t('tooManyAttempts', { seconds: wait })}</p>}
      {!locked && error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <button type="submit" className="btn-primary w-full" disabled={busy || locked || !email || !password}>
        {busy ? t('signingIn') : t('signIn')}
      </button>
      <div className="text-center">
        <Link to="/forgot-password" className="text-sm text-brand-600 hover:underline">{t('forgotPassword')}</Link>
      </div>
    </form>
  )
}
