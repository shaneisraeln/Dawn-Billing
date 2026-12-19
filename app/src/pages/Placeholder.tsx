import type { StringKey } from '../i18n/strings'
import { useI18n } from '../i18n/I18nProvider'

export function Placeholder({ title }: { title: StringKey }) {
  const { t } = useI18n()
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <h1 className="text-2xl font-semibold">{t(title)}</h1>
      <div className="card p-8 text-center text-slate-500">{t('comingSoon')}</div>
    </div>
  )
}
