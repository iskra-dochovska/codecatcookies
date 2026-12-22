// Home base for delivery distance calc: Vancho Mickov, Karpos, Skopje (street-level geocode).
export const HOME_LAT = 42.001725
export const HOME_LNG = 21.3797106

// Straight-line distance underestimates actual driving distance through streets.
export const ROAD_FACTOR = 1.3

export const MAX_RADIUS_KM = 15

// Rough bounding box around greater Skopje, used to bias address search results.
export const SKOPJE_BBOX: [number, number, number, number] = [21.28, 41.92, 21.56, 42.08]

export const FEE_BANDS: { maxKm: number; fee: number }[] = [
  { maxKm: 3, fee: 100 },
  { maxKm: 6, fee: 150 },
  { maxKm: 10, fee: 200 },
  { maxKm: 15, fee: 280 },
]

// 95 octane @ ~84 MKD/L, Fiat Punto 1.2 8V real-world city consumption ~7.2-9.1 L/100km.
export const FUEL_COST_PER_KM = 7

export function feeForDistance(distanceKm: number): number | null {
  const band = FEE_BANDS.find((b) => distanceKm <= b.maxKm)
  return band ? band.fee : null
}
