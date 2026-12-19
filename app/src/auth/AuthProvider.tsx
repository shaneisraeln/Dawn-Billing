import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'

export type AuthStatus =
  | 'loading' // checking the saved session
  | 'signedOut' // never signed in / signed out on purpose
  | 'expired' // was signed in, session ended by itself or was revoked
  | 'notMember' // signed in, but not in studio_members
  | 'member' // allowed in

type Member = { name: string }

type Auth = {
  status: AuthStatus
  session: Session | null
  member: Member | null
  lastEmail: string
  signOut: (scope?: 'local' | 'global') => Promise<void>
}

const AuthContext = createContext<Auth | null>(null)

async function loadMember(userId: string): Promise<Member | null> {
  const { data, error } = await supabase.from('studio_members').select('name').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return data
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<Member | null>(null)
  const [lastEmail, setLastEmail] = useState('')
  const hadSession = useRef(false)
  const signingOut = useRef(false)

  const applySession = useCallback(async (next: Session | null) => {
    setSession(next)
    if (!next) {
      setMember(null)
      setStatus(hadSession.current && !signingOut.current ? 'expired' : 'signedOut')
      signingOut.current = false
      return
    }
    hadSession.current = true
    setLastEmail(next.user.email ?? '')
    try {
      const m = await loadMember(next.user.id)
      setMember(m)
      setStatus(m ? 'member' : 'notMember')
    } catch {
      // Could not reach the database: keep the user where they are; data calls will show their own errors.
      setStatus((s) => (s === 'loading' ? 'member' : s))
    }
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => applySession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'INITIAL_SESSION') return // handled by getSession above
      if (event === 'TOKEN_REFRESHED' && next) {
        setSession(next)
        return
      }
      // Defer: Supabase recommends not awaiting other calls inside this callback.
      setTimeout(() => applySession(next), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [applySession])

  const signOut = useCallback(async (scope: 'local' | 'global' = 'local') => {
    signingOut.current = true
    hadSession.current = false
    await supabase.auth.signOut({ scope })
  }, [])

  const value = useMemo(() => ({ status, session, member, lastEmail, signOut }), [status, session, member, lastEmail, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
