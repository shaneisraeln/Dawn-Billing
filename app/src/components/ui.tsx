import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { formatRupees, parseRupees } from '../lib/money'

export function Field({ label, help, error, optional, children }: {
  label: string
  help?: string
  error?: string | null
  optional?: boolean
  children: (id: string) => ReactNode
}) {
  const { t } = useI18n()
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="label">
        {label} {optional && <span className="font-normal text-slate-400">({t('optional')})</span>}
      </label>
      {children(id)}
      {error ? <p className="mt-1 text-xs text-red-700">{error}</p> : help ? <p className="mt-1 text-xs text-slate-500">{help}</p> : null}
    </div>
  )
}

/** Rupee input that reads/writes paise. Shows the error itself when invalid. */
export function MoneyInput({ id, value, onChange, onValidChange }: {
  id?: string
  value: number
  onChange: (paise: number) => void
  onValidChange?: (valid: boolean) => void
}) {
  const { t } = useI18n()
  const [text, setText] = useState(() => (value / 100).toString())
  const [invalid, setInvalid] = useState(false)
  const lastValue = useRef(value)

  // Follow outside changes (e.g. "use lines total") without clobbering typing.
  useEffect(() => {
    if (value !== lastValue.current) {
      lastValue.current = value
      setText((value / 100).toString())
      setInvalid(false)
    }
  }, [value])

  return (
    <div>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">₹</span>
        <input id={id} inputMode="decimal" className={`input pl-7 tabular-nums ${invalid ? 'border-red-400' : ''}`} value={text}
          onChange={(e) => {
            setText(e.target.value)
            const p = e.target.value.trim() === '' ? 0 : parseRupees(e.target.value)
            setInvalid(p === null)
            onValidChange?.(p !== null)
            if (p !== null) {
              lastValue.current = p
              onChange(p)
            }
          }} />
      </div>
      {invalid && <p className="mt-1 text-xs text-red-700">{t('invalidAmount')}</p>}
    </div>
  )
}

export function Money({ paise, className = '' }: { paise: number; className?: string }) {
  return <span className={`tabular-nums ${className}`}>{formatRupees(paise)}</span>
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

export function Notice({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = { error: 'bg-red-50 text-red-800', success: 'bg-green-50 text-green-900', info: 'bg-slate-50 text-slate-700' }
  return <p role={kind === 'error' ? 'alert' : 'status'} className={`rounded-md p-3 text-sm ${styles[kind]}`}>{children}</p>
}

export function Badge({ tone, children }: { tone: 'green' | 'grey' | 'blue' | 'amber'; children: ReactNode }) {
  const tones = {
    green: 'bg-green-50 text-green-800 ring-green-200',
    grey: 'bg-slate-100 text-slate-600 ring-slate-200',
    blue: 'bg-brand-50 text-brand-700 ring-brand-100',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  }
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${tones[tone]}`}>{children}</span>
}

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  const titleId = useId()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-xl bg-white shadow-xl sm:rounded-xl">
        <h2 id={titleId} className="border-b border-slate-200 px-5 py-4 text-lg font-semibold">{title}</h2>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</div>
      </div>
    </div>
  )
}

export function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30">
      {children}
    </button>
  )
}

export const ArrowUp = () => <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 19V5M5 12l7-7 7 7" /></svg>
export const ArrowDown = () => <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 5v14M19 12l-7 7-7-7" /></svg>
export const Trash = () => <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
export const Pencil = () => <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" /></svg>
