import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Icon } from '../components/AppLayout'
import { useI18n } from '../i18n/I18nProvider'
import { formatRupees } from '../lib/money'

// M0: layout only. Figures are wired up in later milestones (M2–M6).
export function Dashboard() {
  const { t } = useI18n()
  const { member } = useAuth()

  const cards = [
    { label: t('todayCollection'), value: formatRupees(0) },
    { label: t('totalToCollect'), value: formatRupees(0) },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('welcome')}, {member?.name}</h1>
        <div className="flex gap-2">
          <Link to="/bills/new" className="btn-primary"><Icon name="bill" />{t('newBill')}</Link>
          <Link to="/quotations/new" className="btn-secondary"><Icon name="quote" />{t('newQuotation')}</Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-4">
            <div className="text-sm text-slate-500">{c.label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{c.value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {[t('upcomingEvents'), t('recentBills'), t('recentQuotations')].map((title) => (
          <section key={title} className="card">
            <h2 className="border-b border-slate-200 px-4 py-3 font-semibold">{title}</h2>
            <p className="px-4 py-6 text-sm text-slate-500">{t('nothingYet')}</p>
          </section>
        ))}
      </div>
    </div>
  )
}
