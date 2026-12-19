import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useI18n } from '../i18n/I18nProvider'
import { supabase } from '../lib/supabase'

// Public page for customers (PRD P1/P2). Reachable without signing in, and only
// through get_shared_document(token). Full print layout comes in M3.
export function SharedDocument() {
  const { t } = useI18n()
  const { token = '' } = useParams()
  const [state, setState] = useState<'loading' | 'missing' | { type: string; number: string; studio: { name: string } }>('loading')

  useEffect(() => {
    supabase.rpc('get_shared_document', { token }).then(({ data, error }) => {
      setState(error || !data ? 'missing' : data)
    })
  }, [token])

  if (state === 'loading') return <p className="p-8 text-center text-slate-500">{t('loading')}</p>
  if (state === 'missing') return <p className="p-8 text-center text-slate-600">{t('documentNotFound')}</p>
  return (
    <div className="mx-auto max-w-2xl p-6">
      <div className="card p-6">
        <div className="text-lg font-semibold">{state.studio.name}</div>
        <div className="text-slate-600">{state.type === 'bill' ? 'BILL' : 'QUOTATION'} {state.number}</div>
      </div>
    </div>
  )
}
