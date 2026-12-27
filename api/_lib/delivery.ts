import { FEE_BANDS, HOME_LAT, HOME_LNG, MAX_RADIUS_KM, ROAD_FACTOR, feeForDistance } from '../../src/lib/deliveryConstants.js'

const MAPBOX_TOKEN = process.env.VITE_MAPBOX_TOKEN

export type DeliveryQuote =
  | { status: 'ok'; distanceKm: number; fee: number; lat: number; lng: number }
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

async function retrieveMapboxCoords(mapboxId: string, sessionToken: string): Promise<{ lat: number; lng: number } | null> {
  const url = `https://api.mapbox.com/search/searchbox/v1/retrieve/${encodeURIComponent(mapboxId)}?access_token=${MAPBOX_TOKEN}&session_token=${encodeURIComponent(sessionToken)}`

  try {
    const response = await fetch(url)
    if (!response.ok) {
      console.error('mapbox retrieve failed', response.status, await response.text().catch(() => ''))
      return null
    }

    const body = (await response.json()) as {
      features?: { geometry: { coordinates: [number, number] } }[]
    }
    const feature = body.features?.[0]
    if (!feature) {
      console.error('mapbox retrieve returned no features', JSON.stringify(body))
      return null
    }

    const [lng, lat] = feature.geometry.coordinates
    return { lat, lng }
  } catch (error) {
    console.error('mapbox retrieve failure', error)
    return null
  }
}

export async function getDeliveryQuote(mapboxId: string, sessionToken: string): Promise<DeliveryQuote> {
  const coords = await retrieveMapboxCoords(mapboxId, sessionToken)
  if (!coords) return { status: 'not_found' }

  const distanceKm = haversineKm(HOME_LAT, HOME_LNG, coords.lat, coords.lng) * ROAD_FACTOR

  if (distanceKm > MAX_RADIUS_KM) return { status: 'out_of_zone', distanceKm }

  const fee = feeForDistance(distanceKm)
  if (fee === null) return { status: 'out_of_zone', distanceKm }

  return { status: 'ok', distanceKm, fee, lat: coords.lat, lng: coords.lng }
}

export { FEE_BANDS, MAX_RADIUS_KM }
