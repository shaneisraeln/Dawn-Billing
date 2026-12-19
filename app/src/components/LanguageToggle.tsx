import { useI18n } from '../i18n/I18nProvider'

export function LanguageToggle({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useI18n()
  return (
    <div role="group" aria-label={t('language')} className={`inline-flex overflow-hidden rounded-md border border-slate-300 bg-white text-sm ${className}`}>
      {(['en', 'ta'] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`min-h-9 px-3 font-medium ${lang === l ? 'bg-brand-600 text-white' : 'text-slate-700 hover:bg-slate-50'}`}
        >
          {l === 'en' ? 'English' : 'தமிழ்'}
        </button>
      ))}
    </div>
  )
}
