import { supabase } from './supabase'

export type EventRow = {
  id: string
  name: string
  date: string
  start_time: string | null
  end_time: string | null
  venue: string | null
  source: 'booked' | 'pending'
  doc_id: string
  doc_number: string
  customer_name: string | null
  customer_phone: string | null
  balance: number | null
}

/** Local calendar date as YYYY-MM-DD (the studio's phone/computer is in India). */
export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number)
  return isoDate(new Date(y, m - 1, d + n))
}

export async function fetchEvents(opts: { from?: string; to?: string; includePending: boolean; limit?: number; ascending?: boolean }) {
  let q = supabase.from('event_list').select('*')
  if (opts.from) q = q.gte('date', opts.from)
  if (opts.to) q = q.lte('date', opts.to)
  if (!opts.includePending) q = q.eq('source', 'booked')
  const asc = opts.ascending ?? true
  q = q.order('date', { ascending: asc }).order('start_time', { ascending: asc, nullsFirst: true })
  if (opts.limit) q = q.limit(opts.limit)
  return q
}

export function docLink(e: EventRow) {
  return e.source === 'booked' ? `/bills/${e.doc_id}` : `/quotations/${e.doc_id}`
}
