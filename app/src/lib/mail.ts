// One-click email drafts (2026-12-21): opens a ready-to-send draft in the
// signed-in person's mail, with recipient, subject and message filled in.
//  - Computer: Gmail (or Outlook) in the browser, using the account that
//    matches the email signed in to this app (Gmail's `authuser`).
//  - Phone: the phone's mail app (usually the Gmail app), via mailto:, which
//    is the dependable way to open an app on Android and iPhone.
// The choice can be overridden per device in Settings → Account.

export type MailApp = 'auto' | 'gmail' | 'outlook' | 'device'
type Resolved = Exclude<MailApp, 'auto'>

const KEY = 'dawn.mailApp'

export function getMailApp(): MailApp {
  const v = localStorage.getItem(KEY)
  return v === 'gmail' || v === 'outlook' || v === 'device' ? v : 'auto'
}

export function setMailApp(app: MailApp) {
  localStorage.setItem(KEY, app)
}

const isPhone = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)

export function resolveMailApp(app: MailApp, fromEmail: string | null | undefined): Resolved {
  if (app !== 'auto') return app
  if (isPhone()) return 'device'
  const domain = (fromEmail ?? '').split('@')[1]?.toLowerCase() ?? ''
  if (domain === 'gmail.com' || domain === 'googlemail.com') return 'gmail'
  if (/^(outlook|hotmail|live|msn)\./.test(domain)) return 'outlook'
  return 'device'
}

export const MAIL_APP_NAMES: Record<Resolved, string> = {
  gmail: 'Gmail',
  outlook: 'Outlook',
  device: 'Mail',
}

export function composeEmail(opts: { to: string | null | undefined; subject: string; body: string; from: string | null | undefined; app?: MailApp }) {
  const app = resolveMailApp(opts.app ?? getMailApp(), opts.from)
  const to = (opts.to ?? '').trim()
  const enc = encodeURIComponent
  let url: string
  if (app === 'gmail') {
    const p = new URLSearchParams({ view: 'cm', fs: '1', tf: '1', to, su: opts.subject, body: opts.body })
    if (opts.from) p.set('authuser', opts.from)
    url = `https://mail.google.com/mail/?${p.toString().replaceAll('+', '%20')}`
  } else if (app === 'outlook') {
    url = `https://outlook.live.com/mail/0/deeplink/compose?to=${enc(to)}&subject=${enc(opts.subject)}&body=${enc(opts.body)}`
  } else {
    url = `mailto:${enc(to)}?subject=${enc(opts.subject)}&body=${enc(opts.body)}`
  }
  return { url, app, newTab: app !== 'device' }
}
