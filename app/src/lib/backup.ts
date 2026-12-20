// Full backup of the studio's data as one JSON file (PRD Q10).
// Restore with app/scripts/restore-backup.mjs into an empty project.
import { supabase } from './supabase'

export const BACKUP_TABLES = [
  'studio_settings',
  'item_categories',
  'items',
  'packages',
  'package_lines',
  'event_types',
  'payment_methods',
  'discount_presets',
  'customers',
  'quotations',
  'bills',
  'doc_lines',
  'events',
  'payments',
  'reminders',
  'counters',
] as const

const PAGE = 1000

async function readAll(table: string) {
  const rows: unknown[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + PAGE - 1)
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) return rows
  }
}

export async function downloadBackup() {
  const tables: Record<string, unknown[]> = {}
  for (const t of BACKUP_TABLES) tables[t] = await readAll(t)
  const now = new Date()
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const backup = { app: 'dawn-billing', format: 1, exported_at: now.toISOString(), tables }
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `dawn-billing-backup-${stamp}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  localStorage.setItem('dawn.lastBackup', now.toISOString())
  return Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]))
}

export function lastBackupAt() {
  return localStorage.getItem('dawn.lastBackup')
}
