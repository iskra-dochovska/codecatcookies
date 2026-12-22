import { FEE_BANDS, HOME_LAT, HOME_LNG, MAX_RADIUS_KM, ROAD_FACTOR, feeForDistance } from '../../src/lib/deliveryConstants'

const NOMINATIM_USER_AGENT = 'codecatcookies-delivery/1.0 (info@codecatcookies.com)'

export type DeliveryQuote =
  | { status: 'ok'; distanceKm: number; fee: number }
  | { status: 'not_found' }
  | { status: 'out_of_zone'; distanceKm: number }

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const earthRadiusKm = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  const query = `${address}, Skopje, North Macedonia`
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`

  try {
    const response = await fetch(url, { headers: { 'User-Agent': NOMINATIM_USER_AGENT } })
    if (!response.ok) return null

    const results = (await response.json()) as { lat: string; lon: string }[]
    if (!results.length) return null

    return { lat: Number(results[0].lat), lng: Number(results[0].lon) }
  } catch (error) {
    console.error('geocode failure', error)
    return null
  }
}

export async function getDeliveryQuote(address: string): Promise<DeliveryQuote> {
  const coords = await geocodeAddress(address)
  if (!coords) return { status: 'not_found' }

  const distanceKm = haversineKm(HOME_LAT, HOME_LNG, coords.lat, coords.lng) * ROAD_FACTOR

  if (distanceKm > MAX_RADIUS_KM) return { status: 'out_of_zone', distanceKm }

  const fee = feeForDistance(distanceKm)
  if (fee === null) return { status: 'out_of_zone', distanceKm }

  return { status: 'ok', distanceKm, fee }
}

export { FEE_BANDS, MAX_RADIUS_KM }
