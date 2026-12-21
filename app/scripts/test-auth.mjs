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
  'item_categories', 'event_types', 'payment_methods', 'discount_presets', 'bill_list', 'quotation_list', 'dues_list', 'event_list', 'customer_list']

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

// ---- M2: counter bill ------------------------------------------------------
const LINE = [{ item_id: null, description: 'Passport photo', qty: 1, rate: 15000, discount: 0 }]
const counterBill = (c, args) => c.rpc('create_counter_bill', { p_customer: {}, p_lines: LINE, p_discount: 0, p_language: 'en', p_payment: { method: 'cash', amount: 15000 }, ...args })

await test('Non-member cannot create a bill', async () => {
  const { error } = await counterBill(await signedIn(OUTSIDER), {})
  assert(error, 'outsider create_counter_bill should fail')
})

await test('Counter bill: walk-in paid in cash is saved with its payment', async () => {
  const c = await signedIn(MEMBER)
  const { data, error } = await counterBill(c, {})
  assert(!error && /^B-\d{4}$/.test(data.number), `create: ${error?.message}`)
  const { data: t } = await c.from('bill_totals').select('*').eq('bill_id', data.id).single()
  assert(t.total === 15000 && t.paid === 15000 && t.status === 'paid', `totals: ${JSON.stringify(t)}`)
  const { data: shared } = await client().rpc('get_shared_document', { token: data.share_token })
  assert(shared?.type === 'bill' && shared.payments[0].method_en === 'Cash', 'share link shows the bill and payment')
})

await test('Counter bill: pay later needs a customer; then shows as unpaid', async () => {
  const c = await signedIn(MEMBER)
  const { error } = await counterBill(c, { p_payment: null })
  assert(error?.message.includes('customer_required'), `expected customer_required, got ${error?.message}`)
  const { data, error: e2 } = await counterBill(c, { p_payment: null, p_customer: { name: 'Later' } })
  assert(!e2, `pay later with name: ${e2?.message}`)
  const { data: row } = await c.from('bill_list').select('status, balance, customer_name').eq('id', data.id).single()
  assert(row.status === 'unpaid' && row.balance === 15000 && row.customer_name === 'Later', JSON.stringify(row))
})

await test('Counter bill: same phone reuses the customer; phone is normalized', async () => {
  const c = await signedIn(MEMBER)
  const phone = `9${String(Date.now()).slice(-9)}`
  const a = await counterBill(c, { p_customer: { name: 'Ravi', phone: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` } })
  const b = await counterBill(c, { p_customer: { phone } })
  assert(!a.error && !b.error, `${a.error?.message} ${b.error?.message}`)
  const { data: bills } = await c.from('bills').select('customer_id').in('id', [a.data.id, b.data.id])
  assert(bills[0].customer_id === bills[1].customer_id, 'both bills should share one customer')
  const { data: cust } = await c.from('customers').select('name, phone').eq('id', bills[0].customer_id).single()
  assert(cust.phone === phone && cust.name === 'Ravi', JSON.stringify(cust))
  const { error } = await counterBill(c, { p_customer: { phone: '12345' } })
  assert(error?.message.includes('bad_phone'), 'short phone refused')
})

await test('Counter bill: bad amounts and discounts are refused and nothing is half-saved', async () => {
  const c = await signedIn(MEMBER)
  const before = (await c.from('bills').select('id', { count: 'exact', head: true })).count
  const { data: nextBefore } = await c.from('counters').select('next_value').eq('name', 'bill').single()
  for (const [args, code] of [
    [{ p_payment: { method: 'cash', amount: 99999 } }, 'bad_amount'],
    [{ p_payment: { method: 'cash', amount: 0 } }, 'bad_amount'],
    [{ p_payment: { method: 'bitcoin', amount: 100 } }, 'bad_method'],
    [{ p_discount: 20000 }, 'discount_too_big'],
    [{ p_lines: [] }, 'no_lines'],
  ]) {
    const { error } = await counterBill(c, args)
    assert(error?.message.includes(code), `expected ${code}, got ${error?.message}`)
  }
  const after = (await c.from('bills').select('id', { count: 'exact', head: true })).count
  const { data: nextAfter } = await c.from('counters').select('next_value').eq('name', 'bill').single()
  assert(before === after, 'no bills should be left behind')
  assert(nextBefore.next_value === nextAfter.next_value, 'bill numbers must not be used up by failed saves')
})

await test('Counter bill: part payment leaves the right balance', async () => {
  const c = await signedIn(MEMBER)
  const { data } = await counterBill(c, { p_customer: { name: 'Part' }, p_payment: { method: 'upi', amount: 5000 } })
  const { data: t } = await c.from('bill_totals').select('*').eq('bill_id', data.id).single()
  assert(t.paid === 5000 && t.balance === 10000 && t.status === 'part_paid', JSON.stringify(t))
})

// ---- M3: quotations --------------------------------------------------------
const QLINES = [{ package_id: null, item_id: null, description: 'Gold package', details: '• Photo\n• Video', qty: 1, rate: 11000000, discount: 0 }]
const QEVENTS = [{ name: 'Wedding', date: '2027-02-14', start_time: '09:00', end_time: '', venue: 'Hall' }, { name: 'Reception', date: '2027-02-14' }]
const saveQ = (c, args) => c.rpc('save_quotation', {
  p_id: null, p_customer: { name: 'Q Test', phone: '9111122222' }, p_events: QEVENTS, p_lines: QLINES,
  p_discount: 0, p_discount_label: null, p_language: 'en', p_valid_until: '2099-01-01', p_terms: 'Terms', p_notes: 'secret note', ...args,
})

await test('Non-member cannot save quotations or change their status', async () => {
  const c = await signedIn(OUTSIDER)
  assert((await saveQ(c, {})).error, 'outsider save_quotation should fail')
  assert((await c.rpc('set_quotation_status', { p_id: '00000000-0000-0000-0000-000000000000', p_status: 'sent' })).error, 'outsider status should fail')
})

await test('Quotation: saves customer, events, lines; share link hides internal notes', async () => {
  const c = await signedIn(MEMBER)
  const { data, error } = await saveQ(c, {})
  assert(!error && /^Q-\d{4}$/.test(data.number), `save: ${error?.message}`)
  const { data: shared } = await client().rpc('get_shared_document', { token: data.share_token })
  assert(shared.type === 'quotation' && shared.events.length === 2 && shared.lines[0].details === '• Photo\n• Video', JSON.stringify(shared).slice(0, 200))
  assert(shared.totals.total === 11000000 && shared.status === 'draft', 'totals and status')
  assert(!JSON.stringify(shared).includes('secret note'), 'internal notes must not be shared')
})

await test('Quotation: editing replaces lines and events; number stays', async () => {
  const c = await signedIn(MEMBER)
  const { data: first } = await saveQ(c, {})
  const { data: again, error } = await saveQ(c, { p_id: first.id, p_events: [QEVENTS[0]], p_lines: [{ ...QLINES[0], rate: 9000000 }], p_discount: 500000 })
  assert(!error && again.number === first.number, `edit: ${error?.message}`)
  const { data: row } = await c.from('quotation_list').select('total, event_count').eq('id', first.id).single()
  assert(row.total === 8500000 && row.event_count === 1, JSON.stringify(row))
})

await test('Quotation: validation (name, phone, event date, lines, discount)', async () => {
  const c = await signedIn(MEMBER)
  for (const [args, code] of [
    [{ p_customer: { name: '', phone: '9111122222' } }, 'name_required'],
    [{ p_customer: { name: 'X', phone: '' } }, 'bad_phone'],
    [{ p_events: [{ name: 'Wedding', date: '' }] }, 'bad_event'],
    [{ p_lines: [] }, 'no_lines'],
    [{ p_discount: 99999999 }, 'discount_too_big'],
  ]) {
    const { error } = await saveQ(c, args)
    assert(error?.message.includes(code), `expected ${code}, got ${error?.message}`)
  }
})

await test('Quotation: declined is locked; expired shows as expired', async () => {
  const c = await signedIn(MEMBER)
  const { data } = await saveQ(c, {})
  assert(!(await c.rpc('set_quotation_status', { p_id: data.id, p_status: 'declined' })).error, 'decline')
  const { error } = await saveQ(c, { p_id: data.id })
  assert(error?.message.includes('locked'), 'declined quotation must not be edited')
  assert((await c.rpc('set_quotation_status', { p_id: data.id, p_status: 'accepted' })).error, 'accepting is not allowed through set_quotation_status')
  const { data: old } = await saveQ(c, { p_valid_until: '2020-01-01' })
  const { data: row } = await c.from('quotation_list').select('status').eq('id', old.id).single()
  assert(row.status === 'expired', `expected expired, got ${row.status}`)
})

// ---- M4: bookings and payments ---------------------------------------------
await test('Non-member cannot accept quotations or touch payments', async () => {
  const c = await signedIn(OUTSIDER)
  const z = '00000000-0000-0000-0000-000000000000'
  assert((await c.rpc('accept_quotation', { p_id: z, p_advance: null })).error, 'accept')
  assert((await c.rpc('add_payment', { p_bill: z, p_amount: 100, p_method: 'cash' })).error, 'add_payment')
  assert((await c.rpc('cancel_payment', { p_payment: z })).error, 'cancel_payment')
  assert((await c.rpc('cancel_bill', { p_bill: z })).error, 'cancel_bill')
})

await test('Customer agreed: booking copies lines, events, discount; advance recorded; quotation locked', async () => {
  const c = await signedIn(MEMBER)
  const { data: q } = await saveQ(c, { p_discount: 1000000, p_discount_label: 'Early' })
  const { data: b, error } = await c.rpc('accept_quotation', { p_id: q.id, p_advance: { amount: 3000000, method: 'upi', date: '2026-01-05' } })
  assert(!error && /^B-\d{4}$/.test(b.number), `accept: ${error?.message}`)
  const { data: t } = await c.from('bill_totals').select('*').eq('bill_id', b.id).single()
  assert(t.total === 10000000 && t.paid === 3000000 && t.balance === 7000000 && t.status === 'part_paid', JSON.stringify(t))
  const { data: bill } = await c.from('bills').select('kind, quotation_id, discount_label, events(count), doc_lines(details)').eq('id', b.id).single()
  assert(bill.kind === 'booking' && bill.quotation_id === q.id && bill.discount_label === 'Early', JSON.stringify(bill))
  assert(bill.events[0].count === 2 && bill.doc_lines[0].details === '• Photo\n• Video', 'events and line details copied')
  const { data: qrow } = await c.from('quotations').select('status, bill_id').eq('id', q.id).single()
  assert(qrow.status === 'accepted' && qrow.bill_id === b.id, JSON.stringify(qrow))
  assert((await c.rpc('accept_quotation', { p_id: q.id, p_advance: null })).error?.message.includes('locked'), 'cannot accept twice')
  assert((await saveQ(c, { p_id: q.id })).error?.message.includes('locked'), 'accepted quotation cannot be edited')
})

await test('Customer agreed: advance larger than the total is refused and nothing is created', async () => {
  const c = await signedIn(MEMBER)
  const { data: q } = await saveQ(c, {})
  const { data: before } = await c.from('counters').select('next_value').eq('name', 'bill').single()
  const { error } = await c.rpc('accept_quotation', { p_id: q.id, p_advance: { amount: 99999999, method: 'cash' } })
  assert(error?.message.includes('bad_amount'), `expected bad_amount, got ${error?.message}`)
  const { data: qrow } = await c.from('quotations').select('status').eq('id', q.id).single()
  const { data: after } = await c.from('counters').select('next_value').eq('name', 'bill').single()
  assert(qrow.status === 'draft' && before.next_value === after.next_value, 'quotation untouched, no bill number used')
})

await test('Payments: add up to the balance, never more; cancelled payments stop counting', async () => {
  const c = await signedIn(MEMBER)
  const { data: q } = await saveQ(c, {})
  const { data: b } = await c.rpc('accept_quotation', { p_id: q.id, p_advance: null })
  const total = 11000000
  const { data: p1, error: e1 } = await c.rpc('add_payment', { p_bill: b.id, p_amount: 6000000, p_method: 'cash', p_date: null, p_note: 'first' })
  assert(!e1, `add: ${e1?.message}`)
  assert((await c.rpc('add_payment', { p_bill: b.id, p_amount: 6000000, p_method: 'cash' })).error?.message.includes('bad_amount'), 'overpay refused')
  assert((await c.rpc('add_payment', { p_bill: b.id, p_amount: 100, p_method: 'cash', p_date: '2099-01-01' })).error?.message.includes('future_date'), 'future date refused')
  assert(!(await c.rpc('cancel_payment', { p_payment: p1, p_reason: 'typo' })).error, 'cancel payment')
  const { data: t } = await c.from('bill_totals').select('paid, balance').eq('bill_id', b.id).single()
  assert(t.paid === 0 && t.balance === total, JSON.stringify(t))
  const { data: kept } = await c.from('payments').select('cancelled, cancel_reason').eq('id', p1).single()
  assert(kept.cancelled && kept.cancel_reason === 'typo', 'cancelled payment kept in history')
  assert(!(await c.rpc('add_payment', { p_bill: b.id, p_amount: total, p_method: 'bank' })).error, 'pay in full')
  const { data: t2 } = await c.from('bill_totals').select('status').eq('bill_id', b.id).single()
  assert(t2.status === 'paid', 'now paid')
})

await test('Cancel bill: blocked while payments exist; undoing a booking reopens its quotation', async () => {
  const c = await signedIn(MEMBER)
  const { data: q } = await saveQ(c, {})
  const { data: b } = await c.rpc('accept_quotation', { p_id: q.id, p_advance: { amount: 100000, method: 'cash' } })
  assert((await c.rpc('cancel_bill', { p_bill: b.id })).error?.message.includes('has_payments'), 'blocked with payments')
  const { data: pay } = await c.from('payments').select('id').eq('bill_id', b.id).single()
  await c.rpc('cancel_payment', { p_payment: pay.id })
  assert(!(await c.rpc('cancel_bill', { p_bill: b.id, p_reason: 'Wrong customer' })).error, 'cancel bill')
  const { data: row } = await c.from('bill_list').select('status').eq('id', b.id).single()
  const { data: qrow } = await c.from('quotations').select('status, bill_id').eq('id', q.id).single()
  assert(row.status === 'cancelled' && qrow.status === 'sent' && qrow.bill_id === null, `${row.status} ${JSON.stringify(qrow)}`)
  assert((await c.rpc('add_payment', { p_bill: b.id, p_amount: 100, p_method: 'cash' })).error?.message.includes('bill_cancelled'), 'no payments on cancelled bills')
  const { data: shared } = await client().rpc('get_shared_document', { token: (await c.from('bills').select('share_token').eq('id', b.id).single()).data.share_token })
  assert(shared.cancelled === true && shared.payments.length === 0, 'share link shows cancelled, without cancelled payments')
  assert(!(await c.rpc('accept_quotation', { p_id: q.id, p_advance: null })).error, 'reopened quotation can be accepted again')
})

// ---- M5: money to collect --------------------------------------------------
await test('Counter part payment without a customer is refused (needs someone to collect from)', async () => {
  const c = await signedIn(MEMBER)
  const { error } = await counterBill(c, { p_payment: { method: 'cash', amount: 5000 } })
  assert(error?.message.includes('customer_required'), `expected customer_required, got ${error?.message}`)
})

await test('Dues list: only bills with a balance; paid and cancelled bills drop off', async () => {
  const c = await signedIn(MEMBER)
  const { data: open } = await counterBill(c, { p_customer: { name: 'Dues A' }, p_payment: null })
  const { data: paid } = await counterBill(c, { p_customer: { name: 'Dues B' } })
  const { data: gone } = await counterBill(c, { p_customer: { name: 'Dues C' }, p_payment: null })
  await c.rpc('cancel_bill', { p_bill: gone.id })
  const { data: rows } = await c.from('dues_list').select('id, balance, overdue').in('id', [open.id, paid.id, gone.id])
  assert(rows.length === 1 && rows[0].id === open.id && rows[0].balance === 15000 && rows[0].overdue === false, JSON.stringify(rows))
  await c.rpc('add_payment', { p_bill: open.id, p_amount: 15000, p_method: 'cash' })
  const { data: after } = await c.from('dues_list').select('id').eq('id', open.id)
  assert(after.length === 0, 'fully paid bill leaves the list')
})

await test('Dues list: overdue after 30 days or once the last event has passed', async () => {
  const c = await signedIn(MEMBER)
  const { data: q } = await saveQ(c, { p_events: [{ name: 'Wedding', date: '2020-02-14' }], p_valid_until: '2099-01-01' })
  const { data: b } = await c.rpc('accept_quotation', { p_id: q.id, p_advance: null })
  const { data: row } = await c.from('dues_list').select('overdue, last_event_date').eq('id', b.id).single()
  assert(row.overdue === true && row.last_event_date === '2020-02-14', JSON.stringify(row))
  const { data: old } = await counterBill(c, { p_customer: { name: 'Old' }, p_payment: null })
  await c.from('bills').update({ date: '2020-01-01' }).eq('id', old.id)
  const { data: r2 } = await c.from('dues_list').select('overdue, age_days').eq('id', old.id).single()
  assert(r2.overdue === true && r2.age_days > 30, JSON.stringify(r2))
})

await test('Reminders: members can log them, the list shows the last one; non-members cannot', async () => {
  const c = await signedIn(MEMBER)
  const { data: b } = await counterBill(c, { p_customer: { name: 'Remind me', phone: `8${String(Date.now()).slice(-9)}` }, p_payment: null })
  assert(!(await c.from('reminders').insert({ bill_id: b.id, language: 'ta' })).error, 'log reminder')
  await c.from('reminders').insert({ bill_id: b.id, language: 'en' })
  const { data: row } = await c.from('dues_list').select('reminder_count, last_reminder_at').eq('id', b.id).single()
  assert(row.reminder_count === 2 && row.last_reminder_at, JSON.stringify(row))
  const out = await signedIn(OUTSIDER)
  assert((await out.from('reminders').insert({ bill_id: b.id })).error, 'outsider cannot log reminders')
})

// ---- M6: home figures and events ------------------------------------------
await test('Non-member cannot read dashboard figures', async () => {
  assert((await (await signedIn(OUTSIDER)).rpc('dashboard_summary')).error, 'outsider dashboard_summary should fail')
})

await test('Events: bookings listed as booked; open quotations as pending; cancelled/declined left out', async () => {
  const c = await signedIn(MEMBER)
  const day = '2031-03-0' + (1 + Math.floor(Math.random() * 8))
  const ev = [{ name: 'Wedding', date: day }]
  const { data: pending } = await saveQ(c, { p_events: ev })
  const { data: declined } = await saveQ(c, { p_events: ev })
  await c.rpc('set_quotation_status', { p_id: declined.id, p_status: 'declined' })
  const { data: toBook } = await saveQ(c, { p_events: ev })
  const { data: booking } = await c.rpc('accept_quotation', { p_id: toBook.id, p_advance: null })
  const { data: toCancel } = await saveQ(c, { p_events: ev })
  const { data: cancelled } = await c.rpc('accept_quotation', { p_id: toCancel.id, p_advance: null })
  await c.rpc('cancel_bill', { p_bill: cancelled.id })
  const { data: rows } = await c.from('event_list').select('source, doc_id').eq('date', day)
  const by = (id) => rows.filter((r) => r.doc_id === id).map((r) => r.source)
  assert(by(pending.id).join() === 'pending', 'open quotation is pending')
  assert(by(declined.id).length === 0, 'declined quotation left out')
  assert(by(toBook.id).length === 0 && by(booking.id).join() === 'booked', 'accepted quotation shows once, as the booking')
  assert(by(cancelled.id).length === 0, 'cancelled booking left out')
  assert(by(toCancel.id).join() === 'pending', 'its reopened quotation shows as pending again')
})

// ---- Customers page ---------------------------------------------------------
await test('Customers: totals leave out cancelled bills; lists filter by customer', async () => {
  const c = await signedIn(MEMBER)
  const phone = `7${String(Date.now()).slice(-9)}`
  const { data: a } = await counterBill(c, { p_customer: { name: 'Totals', phone } })                         // 150 paid
  const { data: b } = await counterBill(c, { p_customer: { phone }, p_payment: { method: 'cash', amount: 5000 } }) // 150, 50 paid
  const { data: x } = await counterBill(c, { p_customer: { phone }, p_payment: null })                          // cancelled below
  await c.rpc('cancel_bill', { p_bill: x.id })
  const { data: cust } = await c.from('customer_list').select('*').eq('phone', phone).single()
  assert(cust.bill_count === 2 && cust.total_billed === 30000 && cust.total_paid === 20000 && cust.balance === 10000, JSON.stringify(cust))
  const { data: bl } = await c.from('bill_list').select('id').eq('customer_id', cust.id)
  assert(bl.length === 3 && [a.id, b.id, x.id].every((id) => bl.some((r) => r.id === id)), 'bill_list by customer (cancelled still listed)')
})

await test('Customers: phone is normalized and must be unique', async () => {
  const c = await signedIn(MEMBER)
  const p = `6${String(Date.now()).slice(-9)}`
  const { data: one, error } = await c.from('customers').insert({ name: 'Norm', phone: `+91 ${p.slice(0, 5)}-${p.slice(5)}` }).select('phone').single()
  assert(!error && one.phone === p, `normalized: ${error?.message ?? one.phone}`)
  const { error: dup } = await c.from('customers').insert({ name: 'Dup', phone: p })
  assert(dup?.code === '23505', `duplicate phone refused, got ${dup?.code}`)
})

// ---- v2.0: bills only (no payments), description, email --------------------
await test('create_bill: walk-in with no customer, description saved, no payments', async () => {
  const c = await signedIn(MEMBER)
  const { data, error } = await c.rpc('create_bill', { p_customer: {}, p_lines: LINE, p_language: 'en', p_description: 'Passport photos for visa' })
  assert(!error && /^B-\d{4}$/.test(data.number), `create_bill: ${error?.message}`)
  const { data: shared } = await client().rpc('get_shared_document', { token: data.share_token })
  assert(shared.description === 'Passport photos for visa' && shared.customer === null && shared.payments.length === 0, JSON.stringify(shared).slice(0, 200))
  assert(shared.totals.total === 15000, 'total')
})

await test('create_bill: email stored on the customer and shown on the share link; bad email refused', async () => {
  const c = await signedIn(MEMBER)
  const phone = `5${String(Date.now()).slice(-9)}`
  const { data, error } = await c.rpc('create_bill', { p_customer: { name: 'Mail', phone, email: 'Mail.Test@Example.com' }, p_lines: LINE })
  assert(!error, error?.message)
  const { data: cust } = await c.from('customers').select('email').eq('phone', phone).single()
  assert(cust.email === 'mail.test@example.com', `stored lower-case: ${cust.email}`)
  const { data: shared } = await client().rpc('get_shared_document', { token: data.share_token })
  assert(shared.customer.email === 'mail.test@example.com', 'email on share link')
  const { error: bad } = await c.rpc('create_bill', { p_customer: { email: 'not-an-email' }, p_lines: LINE })
  assert(bad?.message.includes('bad_email'), `expected bad_email, got ${bad?.message}`)
  assert((await c.rpc('create_bill', { p_customer: {}, p_lines: [] })).error?.message.includes('no_lines'), 'no lines refused')
  assert((await (await signedIn(OUTSIDER)).rpc('create_bill', { p_customer: {}, p_lines: LINE })).error, 'outsider refused')
})

await test('Dashboard counts bills billed today and this month', async () => {
  const c = await signedIn(MEMBER)
  const { data: before } = await c.rpc('dashboard_summary')
  const { data: b } = await c.rpc('create_bill', { p_customer: {}, p_lines: LINE })
  const { data: after } = await c.rpc('dashboard_summary')
  assert(after.today_bills - before.today_bills === 1 && after.today_billed - before.today_billed === 15000, JSON.stringify([before, after]))
  await c.rpc('cancel_bill', { p_bill: b.id })
  const { data: cancelled } = await c.rpc('dashboard_summary')
  assert(cancelled.today_billed === before.today_billed, 'cancelled bill not counted')
})

// ---- Bill footer: signature and jurisdiction --------------------------------
await test('Shared bills carry the signature and jurisdiction; only members can change them', async () => {
  const c = await signedIn(MEMBER)
  const { data: b } = await c.rpc('create_bill', { p_customer: {}, p_lines: LINE })
  const { data: shared } = await client().rpc('get_shared_document', { token: b.share_token })
  assert('signature_url' in shared.studio && shared.studio.jurisdiction, JSON.stringify(shared.studio))
  const out = await signedIn(OUTSIDER)
  await out.from('studio_settings').update({ jurisdiction: 'Hacked' }).eq('id', true)
  const { data: after } = await client().rpc('get_shared_document', { token: b.share_token })
  assert(after.studio.jurisdiction !== 'Hacked', 'outsider must not change the jurisdiction')
})

console.log(failed ? `\n${failed} test(s) failed` : '\nAll authentication tests passed')
process.exit(failed ? 1 : 0)
