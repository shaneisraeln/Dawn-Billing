// All money is integer paise (PRD §8). Convert only at the edges.

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })

export function formatRupees(paise: number) {
  return inr.format(paise / 100)
}

/** "1,650.50" / "1650" → 165050. Returns null if not a valid amount. */
export function parseRupees(input: string): number | null {
  const clean = input.replace(/[₹,\s]/g, '')
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null
  const [whole, frac = ''] = clean.split('.')
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'))
}
