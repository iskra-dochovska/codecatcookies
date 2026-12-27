import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getDeliveryQuote } from './_lib/delivery.js'

const ID_MAX_LENGTH = 200

function isValidId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= ID_MAX_LENGTH
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const mapboxId = req.body?.mapboxId
  const sessionToken = req.body?.sessionToken
  if (!isValidId(mapboxId) || !isValidId(sessionToken)) {
    res.status(400).json({ error: 'invalid_request' })
    return
  }

  try {
    const quote = await getDeliveryQuote(mapboxId, sessionToken)
    res.status(200).json(quote)
  } catch (error) {
    console.error('delivery quote failure', error)
    res.status(502).json({ error: 'quote_failed' })
  }
}
