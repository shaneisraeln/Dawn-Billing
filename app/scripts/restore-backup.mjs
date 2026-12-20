// Restores a "Download backup" file into an EMPTY Supabase project
// (fresh project, all migrations applied, no customers or bills yet).
//
// Usage (PowerShell):
//   $env:SUPABASE_URL="https://<project>.supabase.co"
//   $env:SUPABASE_SERVICE_ROLE_KEY="<service role key - never commit it>"
//   node scripts/restore-backup.mjs path\to\dawn-billing-backup-2027-01-05.json
//
// Logins are not in the backup: recreate them with add-member.mjs.
// "Who created this" fields are cleared, because user ids differ per project.

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const [file] = process.argv.slice(2)
const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!file || !url || !key) {
  console.error('Usage: node scripts/restore-backup.mjs <backup.json>  (needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)')
  process.exit(1)
}

const backup = JSON.parse(readFileSync(file, 'utf8'))
if (backup.app !== 'dawn-billing' || backup.format !== 1) {
  console.error('This is not a Dawn Billing backup file (format 1).')
  process.exit(1)
}
const T = backup.tables
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

async function count(table) {
  const { count: n, error } = await db.from(table).select('*', { count: 'exact', head: true })
  if (error) throw new Error(`${table}: ${error.message}`)
  return n
}

if ((await count('customers')) > 0 || (await count('bills')) > 0 || (await count('quotations')) > 0) {
  console.error('Refusing to restore: the target already has customers, bills or quotations. Restore only into an empty project.')
  process.exit(1)
}

const strip = (rows) => rows.map(({ created_by: _a, updated_by: _b, ...r }) => r)

async function insert(table, rows, { upsert = false, onConflict } = {}) {
  if (!rows?.length) return
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = strip(rows.slice(i, i + 500))
    const q = upsert ? db.from(table).upsert(chunk, { onConflict }) : db.from(table).insert(chunk)
    const { error } = await q
    if (error) throw new Error(`${table}: ${error.message}`)
  }
  console.log(`  ${table}: ${rows.length}`)
}

try {
  console.log(`Restoring backup from ${backup.exported_at} ...`)
  // Settings: one row that already exists.
  if (T.studio_settings?.[0]) {
    const { id: _id, created_by: _c, updated_by: _u, ...s } = T.studio_settings[0]
    const { error } = await db.from('studio_settings').update(s).eq('id', true)
    if (error) throw new Error(`studio_settings: ${error.message}`)
    console.log('  studio_settings: 1')
  }
  // Seeded option lists: replace with the backup's versions.
  await db.from('event_types').delete().not('id', 'is', null)
  await insert('item_categories', T.item_categories)
  await insert('items', T.items)
  await insert('packages', T.packages)
  await insert('package_lines', T.package_lines)
  await insert('event_types', T.event_types)
  await insert('payment_methods', T.payment_methods, { upsert: true, onConflict: 'code' })
  await insert('discount_presets', T.discount_presets)
  await insert('customers', T.customers)
  // Quotations and bills point at each other: insert quotations first without
  // their bill link, then bills, then put the links back.
  await insert('quotations', (T.quotations ?? []).map((q) => ({ ...q, bill_id: null })))
  await insert('bills', T.bills)
  for (const q of (T.quotations ?? []).filter((x) => x.bill_id)) {
    const { error } = await db.from('quotations').update({ bill_id: q.bill_id }).eq('id', q.id)
    if (error) throw new Error(`quotations.bill_id: ${error.message}`)
  }
  await insert('doc_lines', T.doc_lines)
  await insert('events', T.events)
  await insert('payments', T.payments)
  await insert('reminders', T.reminders)
  // Document numbers carry on where they left off.
  for (const c of T.counters ?? []) {
    const { error } = await db.from('counters').update({ next_value: c.next_value }).eq('name', c.name)
    if (error) throw new Error(`counters: ${error.message}`)
  }
  console.log('  counters: restored')
  console.log('Done. Now create the logins with add-member.mjs.')
} catch (e) {
  console.error(`Restore stopped: ${e.message}`)
  console.error('The target is now partly filled. Reset it (or create a fresh project) before trying again.')
  process.exit(1)
}
