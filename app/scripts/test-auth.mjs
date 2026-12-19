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

const TABLES = ['studio_settings', 'studio_members', 'customers', 'items', 'packages', 'package_lines', 'quotations', 'bills', 'doc_lines', 'events', 'payments', 'reminders', 'counters', 'bill_totals', 'quotation_totals',
  'item_categories', 'event_types', 'payment_methods', 'discount_presets']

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

// ---- M1: catalogue, options, logo storage --------------------------------
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

await test('Non-member cannot change the catalogue or option lists', async () => {
  const c = await signedIn(OUTSIDER)
  const { error: e1 } = await c.rpc('save_package', { pkg: { name_en: 'X', price: 1 }, lines: [] })
  assert(e1, 'outsider save_package should fail')
  const { error: e2 } = await c.from('discount_presets').insert({ name_en: 'X', kind: 'percent', value: 100 })
  assert(e2, 'outsider insert discount should fail')
  const { error: e3 } = await c.from('payment_methods').insert({ code: 'evil', name_en: 'Evil' })
  assert(e3, 'outsider insert payment method should fail')
})

await test('Only members can upload a logo; anyone can view it', async () => {
  const anonUp = await client().storage.from('branding').upload(`anon-${Date.now()}.png`, PNG, { contentType: 'image/png' })
  assert(anonUp.error, 'anon upload should fail')
  const outsider = await signedIn(OUTSIDER)
  const outUp = await outsider.storage.from('branding').upload(`out-${Date.now()}.png`, PNG, { contentType: 'image/png' })
  assert(outUp.error, 'outsider upload should fail')
  const member = await signedIn(MEMBER)
  const path = `test-${Date.now()}.png`
  const up = await member.storage.from('branding').upload(path, PNG, { contentType: 'image/png' })
  assert(!up.error, `member upload: ${up.error?.message}`)
  const url = member.storage.from('branding').getPublicUrl(path).data.publicUrl
  const res = await fetch(url)
  assert(res.ok, `public logo fetch: ${res.status}`)
  const del = await outsider.storage.from('branding').remove([path])
  const still = await fetch(url)
  assert(still.ok && (del.data?.length ?? 0) === 0, 'outsider must not delete the logo')
  const { data: removed, error: rmErr } = await member.storage.from('branding').remove([path])
  assert(!rmErr && removed.length === 1, `member remove: ${rmErr?.message ?? 'nothing removed'}`)
  assert(!(await fetch(url)).ok, 'removed logo should be gone')
})

await test('Non-image files are refused for the logo', async () => {
  const member = await signedIn(MEMBER)
  const up = await member.storage.from('branding').upload(`x-${Date.now()}.html`, Buffer.from('<script>alert(1)</script>'), { contentType: 'text/html' })
  assert(up.error, 'html upload should be refused')
})

await test('save_package saves package and lines together, in order', async () => {
  const c = await signedIn(MEMBER)
  const { data: id, error } = await c.rpc('save_package', {
    pkg: { name_en: 'Test pkg', price: 300000 },
    lines: [{ description_en: 'A', qty: 1, rate: 100000 }, { description_en: 'B', qty: 2, rate: 100000 }],
  })
  assert(!error, `save_package: ${error?.message}`)
  const { data: lines } = await c.from('package_lines').select('description_en, sort_order').eq('package_id', id).order('sort_order')
  assert(lines.map((l) => l.description_en).join() === 'A,B', 'lines saved in order')
  const { error: bad } = await c.rpc('save_package', { pkg: { id, name_en: 'Test pkg', price: 1 }, lines: [{ description_en: 'C', qty: 0, rate: 1 }] })
  assert(bad, 'invalid line (qty 0) should fail')
  const { data: after } = await c.from('package_lines').select('description_en').eq('package_id', id)
  assert(after.length === 2, 'a failed save must not lose the old lines')
  await c.from('packages').delete().eq('id', id)
})

await test('Line discounts reduce totals; percent discounts capped at 100%', async () => {
  const c = await signedIn(MEMBER)
  const { data: cust } = await c.from('customers').insert({ name: 'Disc test' }).select().single()
  const { data: number } = await c.rpc('next_doc_number', { counter_name: 'bill' })
  const { data: bill } = await c.from('bills').insert({ number, kind: 'counter', customer_id: cust.id, discount: 1000 }).select().single()
  const { error: lineErr } = await c.from('doc_lines').insert([
    { bill_id: bill.id, description: 'Frame', qty: 2, rate: 50000, discount: 5000 },
    { bill_id: bill.id, description: 'Print', qty: 1, rate: 2000, discount: 0 },
  ])
  assert(!lineErr, `lines: ${lineErr?.message}`)
  const { data: tot } = await c.from('bill_totals').select('*').eq('bill_id', bill.id).single()
  assert(tot.subtotal === 97000 && tot.total === 96000, `totals: ${JSON.stringify(tot)}`)
  const { error } = await c.from('discount_presets').insert({ name_en: 'Too much', kind: 'percent', value: 10001 })
  assert(error, '>100% discount should be refused')
})

console.log(failed ? `\n${failed} test(s) failed` : '\nAll authentication tests passed')
process.exit(failed ? 1 : 0)
