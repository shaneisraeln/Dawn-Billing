// Authentication acceptance tests (PRD §9) against the LOCAL Supabase.
// Usage: node scripts/test-auth.mjs
// Reads test accounts from ../supabase/local-dev-users.txt (local only, not committed).

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
const ANON = process.env.SUPABASE_ANON_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH'

if (!/127\.0\.0\.1|localhost/.test(URL)) {
  console.error('Refusing to run: these tests create data and are for the local database only.')
  process.exit(1)
}

const users = readFileSync(new globalThis.URL('../../supabase/local-dev-users.txt', import.meta.url), 'utf8')
const cred = (email) => users.match(new RegExp(`${email.replace('.', '\\.')}\\s*/\\s*(\\S+)`))[1]
const MEMBER = { email: 'owner@local.test', password: cred('owner@local.test') }
const OUTSIDER = { email: 'outsider@local.test', password: cred('outsider@local.test') }

const client = () => createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
async function signedIn({ email, password }) {
  const c = client()
  const { error } = await c.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`sign in failed for ${email}: ${error.message}`)
  return c
}

let failed = 0
async function test(name, fn) {
  try {
    await fn()
    console.log(`PASS  ${name}`)
  } catch (e) {
    failed++
    console.log(`FAIL  ${name}\n      ${e.message}`)
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg) }

const TABLES = ['studio_settings', 'studio_members', 'customers', 'items', 'packages', 'quotations', 'bills', 'doc_lines', 'events', 'payments', 'reminders', 'counters', 'bill_totals']

await test('Public sign-up is disabled', async () => {
  const { data, error } = await client().auth.signUp({ email: `stranger${Date.now()}@local.test`, password: 'abcdef123456' })
  assert(error && !data.user, 'sign-up should be refused')
})

await test('Signed-out visitor can read no table', async () => {
  const anon = client()
  for (const t of TABLES) {
    const { data } = await anon.from(t).select('*').limit(1)
    assert(!data || data.length === 0, `anon could read ${t}`)
  }
})

await test('Signed-out visitor cannot write', async () => {
  const { error } = await client().from('customers').insert({ name: 'Hacker' })
  assert(error, 'anon insert should fail')
})

await test('Wrong password is refused', async () => {
  const { error } = await client().auth.signInWithPassword({ email: MEMBER.email, password: 'wrong-password-123' })
  assert(error, 'wrong password should fail')
})

await test('Signed-in non-member sees no data and cannot write', async () => {
  const c = await signedIn(OUTSIDER)
  for (const t of TABLES) {
    const { data } = await c.from(t).select('*').limit(1)
    assert(!data || data.length === 0, `outsider could read ${t}`)
  }
  const { error } = await c.from('customers').insert({ name: 'Outsider' })
  assert(error, 'outsider insert should fail')
  const { error: numErr } = await c.rpc('next_doc_number', { counter_name: 'bill' })
  assert(numErr, 'outsider should not get document numbers')
  const { error: memErr } = await c.from('studio_members').insert({ user_id: (await c.auth.getUser()).data.user.id, name: 'Me' })
  assert(memErr, 'outsider must not add themselves to studio_members')
})

let shareToken
await test('Member can read and write', async () => {
  const c = await signedIn(MEMBER)
  const { data: s, error: se } = await c.from('studio_settings').select('*').single()
  assert(!se && s, 'member should read settings')
  const { data: cust, error: ce } = await c.from('customers').insert({ name: 'Test Customer', phone: `9${Date.now()}`.slice(0, 10) }).select().single()
  assert(!ce, `member insert customer: ${ce?.message}`)
  const { data: number, error: ne } = await c.rpc('next_doc_number', { counter_name: 'quotation' })
  assert(!ne && /^Q-\d{4}$/.test(number), `quotation number: ${ne?.message ?? number}`)
  const { data: q, error: qe } = await c.from('quotations').insert({ number, customer_id: cust.id }).select().single()
  assert(!qe, `member insert quotation: ${qe?.message}`)
  const { error: le } = await c.from('doc_lines').insert({ quotation_id: q.id, description: 'Wedding photography', qty: 1, rate: 5000000 })
  assert(!le, `member insert line: ${le?.message}`)
  assert(q.share_token.length >= 22, 'share token should be long')
  shareToken = q.share_token
  const { error: me } = await c.from('studio_members').insert({ user_id: cust.id, name: 'x' })
  assert(me, 'members cannot add members through the app')
})

await test('Share link shows only its own document', async () => {
  const anon = client()
  const { data, error } = await anon.rpc('get_shared_document', { token: shareToken })
  assert(!error && data?.type === 'quotation' && data.totals.total === 5000000, `shared doc: ${error?.message ?? JSON.stringify(data)}`)
  assert(!('id' in data) && !('share_token' in data), 'shared doc must not leak ids or tokens')
  const { data: bad } = await anon.rpc('get_shared_document', { token: shareToken.slice(0, -1) + (shareToken.endsWith('A') ? 'B' : 'A') })
  assert(bad === null, 'changed token should show nothing')
  const { data: short } = await anon.rpc('get_shared_document', { token: 'abc' })
  assert(short === null, 'short token should show nothing')
})

await test('Regenerating a link kills the old one', async () => {
  const c = await signedIn(MEMBER)
  const { data: q } = await c.from('quotations').select('id').eq('share_token', shareToken).single()
  const { data: fresh, error } = await c.rpc('regenerate_share_token', { doc_type: 'quotation', doc_id: q.id })
  assert(!error && fresh !== shareToken, 'should get a new token')
  const { data: old } = await client().rpc('get_shared_document', { token: shareToken })
  assert(old === null, 'old link should be dead')
})

await test('Weak passwords are refused', async () => {
  const c = await signedIn(MEMBER)
  const { error } = await c.auth.updateUser({ password: 'short1' })
  assert(error, 'short password should be refused')
})

await test('"Sign out of all devices" signs out the other device', async () => {
  const phone = await signedIn(MEMBER)
  const computer = await signedIn(MEMBER)
  const { error } = await computer.auth.signOut({ scope: 'global' })
  assert(!error, `global sign out: ${error?.message}`)
  const { data: { session } } = await phone.auth.getSession()
  const { error: refreshErr } = await phone.auth.refreshSession({ refresh_token: session.refresh_token })
  assert(refreshErr, 'the phone session should no longer refresh')
})

console.log(failed ? `\n${failed} test(s) failed` : '\nAll authentication tests passed')
process.exit(failed ? 1 : 0)
