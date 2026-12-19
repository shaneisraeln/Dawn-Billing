import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { upiLink } from '../lib/upi'

/** QR code that opens any UPI app with the amount filled in. */
export function UpiQr({ upiId, name, amountPaise, note, size = 160, className = '' }: {
  upiId: string
  name: string
  amountPaise?: number
  note?: string
  size?: number
  className?: string
}) {
  const link = upiLink({ upiId, name, amountPaise, note })
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    QRCode.toDataURL(link, { margin: 1, width: size * 2, errorCorrectionLevel: 'M' })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(null))
    return () => { alive = false }
  }, [link, size])

  if (!src) return <div style={{ width: size, height: size }} className={`rounded bg-slate-100 ${className}`} />
  return <img src={src} width={size} height={size} alt="UPI QR" className={className} />
}
