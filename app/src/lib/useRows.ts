import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

/** Loads all rows of a table, ordered, with a reload function. */
export function useRows<T>(table: string, orderBy: string[] = ['sort_order']) {
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const orderKey = orderBy.join(',')

  const reload = useCallback(async () => {
    let q = supabase.from(table).select('*')
    for (const col of orderKey.split(',')) q = q.order(col)
    const { data, error: err } = await q
    setError(err ? err.message : null)
    if (!err) setRows((data ?? []) as T[])
    setLoading(false)
  }, [table, orderKey])

  useEffect(() => {
    reload()
  }, [reload])

  return { rows, loading, error, reload }
}

/** Move one row up/down and renumber the whole list 0..n-1 (heals gaps and duplicates). */
export async function moveRow<T extends Record<string, unknown>>(table: string, key: keyof T & string, rows: T[], index: number, delta: -1 | 1) {
  const target = index + delta
  if (target < 0 || target >= rows.length) return null
  const next = [...rows]
  ;[next[index], next[target]] = [next[target], next[index]]
  const updates = next
    .map((row, pos) => ({ row, pos }))
    .filter(({ row, pos }) => row.sort_order !== pos)
    .map(({ row, pos }) => supabase.from(table).update({ sort_order: pos }).eq(String(key), row[key] as string))
  const results = await Promise.all(updates)
  return results.find((r) => r.error)?.error ?? null
}
