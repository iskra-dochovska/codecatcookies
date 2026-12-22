import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getDeliveryQuote } from './_lib/delivery'

const ADDRESS_MAX_LENGTH = 200
const SQL_INJECTION_PATTERN =
  /(\bunion\s+select\b|\bdrop\s+table\b|\binsert\s+into\b.*\bvalues\b|\bdelete\s+from\b|\bor\s+1\s*=\s*1\b|'\s*or\s*'|\/\*|\*\/|;\s*(drop|delete|update|insert)\b|xp_cmdshell)/i

function hasControlChars(value: string) {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code <= 8 || code === 11 || code === 12 || (code >= 14 && code <= 31)) return true
  }
  return false
}

function isValidAddress(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= ADDRESS_MAX_LENGTH &&
    !hasControlChars(value) &&
    !SQL_INJECTION_PATTERN.test(value)
  )
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const address = req.body?.address
  if (!isValidAddress(address)) {
    res.status(400).json({ error: 'invalid_address' })
    return
  }

  try {
    const quote = await getDeliveryQuote(address.trim())
    res.status(200).json(quote)
  } catch (error) {
    console.error('delivery quote failure', error)
    res.status(502).json({ error: 'quote_failed' })
  }
}
