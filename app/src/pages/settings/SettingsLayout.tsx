import { NavLink, Outlet } from 'react-router-dom'
import type { StringKey } from '../../i18n/strings'
import { useI18n } from '../../i18n/I18nProvider'

const TABS: { to: string; label: StringKey }[] = [
  { to: '/settings', label: 'tabStudio' },
  { to: '/settings/items', label: 'tabItems' },
  { to: '/settings/packages', label: 'tabPackages' },
  { to: '/settings/options', label: 'tabLists' },
  { to: '/settings/account', label: 'tabAccount' },
]

export function SettingsLayout() {
  const { t } = useI18n()
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-2xl font-semibold">{t('navSettings')}</h1>
      <nav className="-mx-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 px-4 md:mx-0 md:px-0">
        {TABS.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.to === '/settings'}
            className={({ isActive }) =>
              `-mb-px shrink-0 border-b-2 px-4 py-3 text-sm font-medium ${isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-600 hover:text-slate-900'}`
            }>
            {t(tab.label)}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
