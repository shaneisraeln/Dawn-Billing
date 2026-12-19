// UPI payment links (PRD §7): upi://pay?pa=<UPI_ID>&pn=<NAME>&am=<AMOUNT>&cu=INR&tn=<NOTE>

export const UPI_ID_PATTERN = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/

export function isValidUpiId(id: string) {
  return UPI_ID_PATTERN.test(id.trim())
}

export function upiLink({ upiId, name, amountPaise, note }: { upiId: string; name: string; amountPaise?: number; note?: string }) {
  const params = new URLSearchParams({ pa: upiId.trim(), pn: name.trim() || 'Studio', cu: 'INR' })
  if (amountPaise && amountPaise > 0) params.set('am', (amountPaise / 100).toFixed(2))
  if (note) params.set('tn', note.slice(0, 50))
  // UPI apps expect %20, not '+', for spaces.
  return `upi://pay?${params.toString().replaceAll('+', '%20')}`
}
