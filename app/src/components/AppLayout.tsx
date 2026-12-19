import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import type { StringKey } from '../i18n/strings'
import { useI18n } from '../i18n/I18nProvider'
import { LanguageToggle } from './LanguageToggle'

type IconName = 'home' | 'bill' | 'quote' | 'users' | 'rupee' | 'calendar' | 'settings'

const ICON_PATHS: Record<IconName, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  quote: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  users: 'M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3 3 0 100-6 3 3 0 000 6zM21 19v-1a4 4 0 00-3-3.9M16 4.1a3 3 0 010 5.8',
  rupee: 'M7 4h10M7 8h10M7 4c4 0 6 2 6 4s-2 4-6 4l7 8',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.6 1.6 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.6 1.6 0 00-2.7 1.1V21a2 2 0 01-4 0v-.1a1.6 1.6 0 00-2.7-1.1l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.6 1.6 0 00-1.1-2.7H3a2 2 0 010-4h.1a1.6 1.6 0 001.1-2.7l-.1-.1a2 2 0 112.8-2.8l.1.1a1.6 1.6 0 002.7-1.1V3a2 2 0 014 0v.1a1.6 1.6 0 002.7 1.1l.1-.1a2 2 0 112.8 2.8l-.1.1a1.6 1.6 0 001.1 2.7H21a2 2 0 010 4h-.1a1.6 1.6 0 00-1.5 1z',
}

export function Icon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={ICON_PATHS[name]} />
    </svg>
  )
}

type NavItem = { to: string; label: StringKey; short?: StringKey; icon: IconName; mobile: boolean }

const NAV: NavItem[] = [
  { to: '/', label: 'navDashboard', icon: 'home', mobile: true },
  { to: '/bills', label: 'navBills', icon: 'bill', mobile: true },
  { to: '/quotations', label: 'navQuotations', icon: 'quote', mobile: true },
  { to: '/dues', label: 'navDues', short: 'navDuesShort', icon: 'rupee', mobile: true },
  { to: '/events', label: 'navEvents', short: 'navEventsShort', icon: 'calendar', mobile: false },
  { to: '/customers', label: 'navCustomers', icon: 'users', mobile: false },
  { to: '/settings', label: 'navSettings', icon: 'settings', mobile: false },
]

export function AppLayout() {
  const { t } = useI18n()
  const { member } = useAuth()
  const location = useLocation()
  const [moreOpen, setMoreOpen] = useState(false)
  const more = NAV.filter((n) => !n.mobile)
  const moreActive = more.some((n) => location.pathname.startsWith(n.to))

  // Close the phone "More" menu after navigating.
  useEffect(() => { setMoreOpen(false) }, [location.pathname])

  return (
    <div className="min-h-dvh md:flex print:block">
      {/* Sidebar (computer) */}
      <aside className="hidden w-60 print:!hidden shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2 border-b border-slate-200 px-5">
          <img src="/favicon.svg" alt="" className="h-7 w-7" />
          <span className="font-semibold">{t('appName')}</span>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50'}`
              }>
              <Icon name={n.icon} />
              {t(n.label)}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          {t('signedInAs')}: <span className="font-medium text-slate-700">{member?.name}</span>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 print:hidden flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 md:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <img src="/favicon.svg" alt="" className="h-7 w-7" />
            <span className="font-semibold">{t('appName')}</span>
          </div>
          <div className="hidden md:block" />
          <LanguageToggle />
        </header>

        <main className="flex-1 p-4 pb-24 md:p-6 md:pb-6 print:p-0">
          <Outlet />
        </main>
      </div>

      {/* Bottom bar (phone) */}
      <nav className="fixed inset-x-0 bottom-0 z-20 print:hidden grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.filter((n) => n.mobile).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'}
            className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive ? 'text-brand-600' : 'text-slate-500'}`}>
            <Icon name={n.icon} />
            <span className="max-w-full truncate px-1">{t(n.short ?? n.label)}</span>
          </NavLink>
        ))}
        <button type="button" onClick={() => setMoreOpen((o) => !o)} aria-expanded={moreOpen}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${moreActive || moreOpen ? 'text-brand-600' : 'text-slate-500'}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
          <span>{t('navMore')}</span>
        </button>
      </nav>

      {/* Phone "More" menu: everything not on the bottom bar */}
      {moreOpen && (
        <div className="fixed inset-0 z-10 bg-slate-900/30 md:hidden print:hidden" onClick={() => setMoreOpen(false)}>
          <nav className="absolute inset-x-3 bottom-[4.5rem] rounded-xl border border-slate-200 bg-white p-2 shadow-xl" onClick={(e) => e.stopPropagation()}>
            {more.map((n) => (
              <NavLink key={n.to} to={n.to}
                className={({ isActive }) => `flex min-h-12 items-center gap-3 rounded-md px-3 text-base font-medium ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-800 hover:bg-slate-50'}`}>
                <Icon name={n.icon} />
                {t(n.label)}
              </NavLink>
            ))}
          </nav>
        </div>
      )}
    </div>
  )
}
