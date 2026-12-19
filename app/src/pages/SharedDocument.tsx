import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { BillDocument } from '../components/BillDocument'
import { useI18n } from '../i18n/I18nProvider'
import type { SharedDoc } from '../lib/document'
import { supabase } from '../lib/supabase'

// Public page for customers (PRD P1/P2). Reachable without signing in, and only
// through get_shared_document(token). Quotation layout comes in M3.
export function SharedDocument() {
  const { t } = useI18n()
  const { token = '' } = useParams()
  const [doc, setDoc] = useState<SharedDoc | null | 'missing'>(null)

  useEffect(() => {
    supabase.rpc('get_shared_document', { token }).then(({ data, error }) => {
      setDoc(error || !data ? 'missing' : (data as SharedDoc))
    })
  }, [token])

  if (doc === null) return <p className="p-8 text-center text-slate-500">{t('loading')}</p>
  if (doc === 'missing') return <p className="p-8 text-center text-slate-600">{t('documentNotFound')}</p>

  return (
    <div className="min-h-dvh bg-slate-100 py-4 sm:py-8 print:bg-white print:py-0">
      <div className="mx-auto max-w-3xl px-3 print:px-0">
        {doc.type === 'bill' ? (
          <div className="card p-5 sm:p-8 print:border-0 print:p-0 print:shadow-none">
            <BillDocument doc={doc} />
          </div>
        ) : (
          <div className="card p-6">{doc.studio.name} · {doc.number}</div>
        )}
        <div className="no-print mt-4 flex justify-center">
          <button className="btn-secondary" onClick={() => window.print()}>{doc.language === 'ta' ? 'அச்சிடு / PDF சேமி' : 'Print / Save as PDF'}</button>
        </div>
      </div>
    </div>
  )
}
