// READ-ONLY checks of the live site and database (PRD §9). Changes nothing.
// Usage (PowerShell), from the app folder:
//   node scripts/check-production.mjs https://<your-site>.pages.dev
// Reads the database URL and public key from .env.production.local.

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const site = (process.argv[2] ?? '').replace(/\/$/, '')
if (!site.startsWith('https://')) {
  console.error('Usage: node scripts/check-production.mjs https://<your-site>.pages.dev')
  process.exit(1)
}
const env = Object.fromEntries(
  readFileSync(new URL('../.env.production.local', import.meta.url), 'utf8')
    .split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
)
const url = env.VITE_SUPABASE_URL
const anonKey = env.VITE_SUPABASE_ANON_KEY
if (!url?.startsWith('https://') || !anonKey) {
  console.error('.env.production.local needs VITE_SUPABASE_URL (https://...) and VITE_SUPABASE_ANON_KEY')
  process.exit(1)
}
if (/service_role|sb_secret_/.test(anonKey) || (() => { try { return JSON.parse(atob(anonKey.split('.')[1])).role === 'service_role' } catch { return false } })()) {
  console.error('DANGER: .env.production.local contains the SERVICE ROLE key. Replace it with the public anon/publishable key now.')
  process.exit(1)
}

const anon = createClient(url, anonKey, { auth: { persistSession: false } })
let failed = 0
async function check(name, fn) {
  try { await fn(); console.log(`PASS  ${name}`) } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message}`) }
}
const assert = (c, m) => { if (!c) throw new Error(m) }

const TABLES = ['studio_settings', 'studio_members', 'customers', 'items', 'packages', 'package_lines', 'quotations', 'bills',
  'doc_lines', 'events', 'payments', 'reminders', 'counters', 'item_categories', 'event_types', 'payment_methods',
  'discount_presets', 'bill_totals', 'quotation_totals', 'bill_list', 'quotation_list', 'dues_list', 'event_list', 'customer_list']

await check('Public sign-up is turned off', async () => {
  // Uses an address that can never receive mail; if sign-up were on this would create a dead, unconfirmed account.
  const { data, error } = await anon.auth.signUp({ email: `signup-check-${Date.now()}@example.invalid`, password: 'checkOnly12345' })
  assert(error && !data.user, 'sign-up is ON: turn off "Allow new users to sign up" in Supabase → Authentication')
})

await check('Signed-out visitors can read no table', async () => {
  for (const t of TABLES) {
    const { data, error } = await anon.from(t).select('*').limit(1)
    assert(error || !data?.length, `anyone can read ${t}`)
  }
})

await check('Database has all migrations (share-link function answers)', async () => {
  const { data, error } = await anon.rpc('get_shared_document', { token: 'x'.repeat(32) })
  assert(!error && data === null, `get_shared_document: ${error?.message ?? 'unexpected data'}`)
})

await check('Site is online and every app address opens the app', async () => {
  for (const path of ['/', '/bills/new', '/settings/items', '/s/abc']) {
    const res = await fetch(site + path)
    const html = await res.text()
    assert(res.ok && html.includes('<div id="root">'), `${path} → ${res.status}`)
  }
})

await check('Security headers are in place', async () => {
  const res = await fetch(site + '/')
  for (const [h, want] of [['x-frame-options', 'DENY'], ['referrer-policy', 'no-referrer'], ['content-security-policy', "frame-ancestors 'none'"]]) {
    assert((res.headers.get(h) ?? '').includes(want), `missing ${h}`)
  }
})

await check('The site uses this database and no secret key', async () => {
  const html = await (await fetch(site + '/')).text()
  const js = html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1]
  assert(js, 'could not find the app script')
  const code = await (await fetch(site + js)).text()
  assert(code.includes(new URL(url).host), 'the site was built for a different database')
  // Look for actual keys, not the words: the Supabase library itself mentions "sb_secret_".
  assert(!/sb_secret_[A-Za-z0-9_-]{8,}/.test(code), 'DANGER: a secret key (sb_secret_...) is inside the published app')
  for (const jwt of code.match(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g) ?? []) {
    let role = ''
    try { role = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).role } catch { /* not a JWT */ }
    assert(role !== 'service_role', 'DANGER: the service_role key is inside the published app')
  }
})

console.log(failed ? `\n${failed} check(s) failed` : '\nAll production checks passed')
process.exit(failed ? 1 : 0)
