import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { FramedSection } from '../components/CookieDecor'
import DatePicker from '../components/DatePicker'
import TimeSelect from '../components/TimeSelect'
import { useCookies } from '../data/CookiesContext'
import { useMerch } from '../data/MerchContext'
import { MIN_CHECKOUT_ITEMS, useCart } from '../cart/CartContext'
import { useLanguage } from '../i18n/LanguageContext'
import { t, ui } from '../i18n/translations'
import { calculateDiscount, type DiscountConfig } from '../lib/discount'
import { HOME_LAT, HOME_LNG, SKOPJE_BBOX } from '../lib/deliveryConstants'

const PICKUP_ADDRESS = 'Vancho Mickov 2b, 1000 Skopje'

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string
mapboxgl.accessToken = MAPBOX_TOKEN

const ADDRESS_SEARCH_DEBOUNCE_MS = 250
const ADDRESS_SEARCH_MIN_LENGTH = 3

type MapboxSuggestion = { mapboxId: string; name: string; address: string }

function pad(value: number) {
  return value.toString().padStart(2, '0')
}

function toISODate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const TIME_SLOTS = (() => {
  const slots: string[] = []
  for (let minutes = 8 * 60; minutes <= 20 * 60; minutes += 30) {
    slots.push(`${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`)
  }
  return slots
})()

const CONFIRMATION_REDIRECT_MS = 4000
const NOTES_MAX_LENGTH = 500

type DeliveryQuoteState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'ok'; distanceKm: number; fee: number }
  | { status: 'not_found' }
  | { status: 'out_of_zone' }
  | { status: 'error' }

function DeliveryMapPreview({ lat, lng }: { lat: number; lng: number }) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [lng, lat],
      zoom: 15,
    })
    new mapboxgl.Marker({ color: '#a13a1e' }).setLngLat([lng, lat]).addTo(map)
    return () => map.remove()
  }, [lat, lng])

  return <div ref={containerRef} className="h-44 w-full overflow-hidden rounded-xl border border-cookie-charcoal/20" />
}

function CheckoutHead() {
  return (
    <>
      <title>Checkout - codecatcookies</title>
      <meta name="robots" content="noindex, nofollow" />
    </>
  )
}

function Checkout() {
  const { lang } = useLanguage()
  const { items, clear } = useCart()
  const { cookies, loading: cookiesLoading } = useCookies()
  const { merch, loading: merchLoading } = useMerch()
  const navigate = useNavigate()

  const cookieLines = Object.entries(items).flatMap(([slug, quantity]) => {
    const cookie = cookies.find((c) => c.slug === slug)
    return cookie ? [{ slug, name: cookie.name, price: cookie.price, quantity }] : []
  })
  const merchLines = Object.entries(items).flatMap(([slug, quantity]) => {
    const merchItem = merch.find((m) => m.slug === slug)
    return merchItem ? [{ slug, name: merchItem.name, price: merchItem.price, quantity }] : []
  })
  const lines = [...cookieLines, ...merchLines]
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0)
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [emailTouched, setEmailTouched] = useState(false)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [notes, setNotes] = useState('')
  const [promoCode, setPromoCode] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(false)
  const [promoError, setPromoError] = useState(false)
  const [promoValid, setPromoValid] = useState(false)
  const [promoDiscount, setPromoDiscount] = useState<DiscountConfig | null>(null)
  const [fulfillmentType, setFulfillmentType] = useState<'pickup' | 'delivery'>('pickup')
  const [deliveryQuery, setDeliveryQuery] = useState('')
  const [suggestions, setSuggestions] = useState<MapboxSuggestion[]>([])
  const [sessionToken, setSessionToken] = useState<string | null>(null)
  const [selected, setSelected] = useState<{ mapboxId: string; address: string; lat: number; lng: number } | null>(
    null,
  )
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuoteState>({ status: 'idle' })

  const discountedTotal =
    promoValid && promoDiscount
      ? total -
        calculateDiscount(
          promoDiscount,
          lines.map((line) => ({ price: line.price, quantity: line.quantity })),
        )
      : total

  const minDate = useMemo(() => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    return toISODate(tomorrow)
  }, [])

  const earliestPickup = useMemo(() => new Date(Date.now() + 24 * 60 * 60 * 1000), [])

  const availableTimes = useMemo(() => {
    if (!date) return TIME_SLOTS
    const [year, month, day] = date.split('-').map(Number)
    return TIME_SLOTS.filter((slot) => {
      const [hour, minute] = slot.split(':').map(Number)
      const slotDate = new Date(year, month - 1, day, hour, minute)
      return slotDate.getTime() >= earliestPickup.getTime()
    })
  }, [date, earliestPickup])

  useEffect(() => {
    if (!submitted) return
    const timeout = setTimeout(() => navigate('/'), CONFIRMATION_REDIRECT_MS)
    return () => clearTimeout(timeout)
  }, [submitted, navigate])

  const handleDateChange = (value: string) => {
    setDate(value)
    setTime('')
  }

  const handlePromoCodeChange = (value: string) => {
    setPromoCode(value)
    setPromoValid(false)
    setPromoError(false)
    setPromoDiscount(null)
  }

  const handlePromoBlur = async () => {
    const code = promoCode.trim()
    if (!code) {
      setPromoValid(false)
      setPromoError(false)
      setPromoDiscount(null)
      return
    }

    try {
      const response = await fetch('/api/validate-promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const body = await response.json().catch(() => null)
      if (promoCode.trim() !== code) return

      const valid = Boolean(body?.valid)
      setPromoValid(valid)
      setPromoError(!valid)
      setPromoDiscount(
        valid
          ? {
              discountType: body.discountType,
              discountScope: body.discountScope,
              discountValue: body.discountValue,
            }
          : null,
      )
    } catch {
      if (promoCode.trim() !== code) return
      setPromoValid(false)
      setPromoDiscount(null)
    }
  }

  useEffect(() => {
    if (fulfillmentType === 'delivery' && !sessionToken) {
      setSessionToken(crypto.randomUUID())
    }
  }, [fulfillmentType, sessionToken])

  useEffect(() => {
    if (fulfillmentType !== 'delivery' || selected || !sessionToken) {
      setSuggestions([])
      return
    }
    const query = deliveryQuery.trim()
    if (query.length < ADDRESS_SEARCH_MIN_LENGTH) {
      setSuggestions([])
      return
    }

    const timeout = setTimeout(async () => {
      try {
        const url = `https://api.mapbox.com/search/searchbox/v1/suggest?q=${encodeURIComponent(query)}&access_token=${MAPBOX_TOKEN}&session_token=${sessionToken}&language=en&country=MK&proximity=${HOME_LNG},${HOME_LAT}&bbox=${SKOPJE_BBOX.join(',')}&limit=5`
        const response = await fetch(url)
        const body = await response.json().catch(() => null)
        if (deliveryQuery.trim() !== query) return
        const results: MapboxSuggestion[] = (body?.suggestions ?? []).map(
          (item: { mapbox_id: string; name: string; full_address?: string; place_formatted?: string }) => ({
            mapboxId: item.mapbox_id,
            name: item.name,
            address: item.full_address ?? item.place_formatted ?? item.name,
          }),
        )
        setSuggestions(results)
      } catch {
        setSuggestions([])
      }
    }, ADDRESS_SEARCH_DEBOUNCE_MS)

    return () => clearTimeout(timeout)
  }, [deliveryQuery, fulfillmentType, selected, sessionToken])

  const handleDeliveryQueryChange = (value: string) => {
    if (selected) {
      setSelected(null)
      setSessionToken(null)
    }
    setDeliveryQuery(value)
    setDeliveryQuote({ status: 'idle' })
  }

  const handleSelectSuggestion = async (suggestion: MapboxSuggestion) => {
    setSuggestions([])
    setDeliveryQuery(suggestion.address)
    setDeliveryQuote({ status: 'checking' })

    try {
      const retrieveUrl = `https://api.mapbox.com/search/searchbox/v1/retrieve/${encodeURIComponent(suggestion.mapboxId)}?access_token=${MAPBOX_TOKEN}&session_token=${sessionToken}`
      const retrieveResponse = await fetch(retrieveUrl)
      const retrieveBody = await retrieveResponse.json().catch(() => null)
      const feature = retrieveBody?.features?.[0]
      if (!feature) {
        setDeliveryQuote({ status: 'error' })
        return
      }

      const [lng, lat] = feature.geometry.coordinates
      const address = feature.properties?.full_address ?? feature.properties?.name ?? suggestion.address
      setSelected({ mapboxId: suggestion.mapboxId, address, lat, lng })
      setDeliveryQuery(address)

      const quoteResponse = await fetch('/api/delivery-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mapboxId: suggestion.mapboxId, sessionToken }),
      })
      const quoteBody = await quoteResponse.json().catch(() => null)
      if (quoteBody?.status === 'ok') {
        setDeliveryQuote({ status: 'ok', distanceKm: quoteBody.distanceKm, fee: quoteBody.fee })
      } else if (quoteBody?.status === 'not_found') {
        setDeliveryQuote({ status: 'not_found' })
      } else if (quoteBody?.status === 'out_of_zone') {
        setDeliveryQuote({ status: 'out_of_zone' })
      } else {
        setDeliveryQuote({ status: 'error' })
      }
    } catch {
      setDeliveryQuote({ status: 'error' })
    }
  }

  const deliveryBlocked =
    fulfillmentType === 'delivery' &&
    (!selected ||
      deliveryQuote.status === 'idle' ||
      deliveryQuote.status === 'checking' ||
      deliveryQuote.status === 'out_of_zone')

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!date || !time || submitting || deliveryBlocked) return

    setSubmitting(true)
    setSubmitError(false)
    setPromoError(false)

    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          date,
          time,
          notes,
          promoCode: promoCode.trim(),
          items: cookieLines.map((line) => ({
            slug: line.slug,
            quantity: line.quantity,
          })),
          merchItems: merchLines.map((line) => ({
            slug: line.slug,
            quantity: line.quantity,
          })),
          fulfillmentType,
          ...(fulfillmentType === 'delivery' && selected
            ? {
                deliveryAddress: selected.address,
                deliveryMapboxId: selected.mapboxId,
                deliverySessionToken: sessionToken,
              }
            : {}),
        }),
      })

      if (!response.ok) {
        const body = await response.json().catch(() => null)
        if (body?.error === 'invalid_promo_code') {
          setPromoValid(false)
          setPromoError(true)
        } else if (body?.error === 'delivery_out_of_zone') {
          setDeliveryQuote({ status: 'out_of_zone' })
        } else {
          setSubmitError(true)
        }
        return
      }

      clear()
      setSubmitted(true)
    } catch {
      setSubmitError(true)
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <section className="mx-auto flex w-full max-w-xl flex-col gap-6 px-6 py-16 text-center">
        <CheckoutHead />
        <h1 className="text-3xl font-black text-cookie-brown uppercase">
          {t(ui, 'orderConfirmedTitle', lang)}
        </h1>
        <p className="text-cookie-charcoal/80">{t(ui, 'orderConfirmedBody', lang)}</p>
      </section>
    )
  }

  if (cookiesLoading || merchLoading) {
    return (
      <section className="mx-auto flex w-full max-w-xl flex-col gap-6 px-6 py-16 text-center">
        <CheckoutHead />
        <p className="font-bold text-cookie-charcoal/60 uppercase">{t(ui, 'loading', lang)}</p>
      </section>
    )
  }

  if (itemCount < MIN_CHECKOUT_ITEMS) {
    return (
      <section className="mx-auto flex w-full max-w-xl flex-col gap-6 px-6 py-16 text-center">
        <CheckoutHead />
        <h1 className="text-3xl font-black text-cookie-brown uppercase">
          {t(ui, 'checkout', lang)}
        </h1>
        <p className="font-bold text-cookie-charcoal/80 uppercase">
          {t(ui, 'checkoutMinNotice', lang).replace('{n}', String(MIN_CHECKOUT_ITEMS - itemCount))}
        </p>
        <Link
          to="/cookies"
          className="mx-auto rounded-full bg-cookie-rust px-6 py-2 text-sm font-bold text-cookie-cream uppercase"
        >
          {t(ui, 'backToCookies', lang)}
        </Link>
      </section>
    )
  }

  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-8 px-6 py-16">
      <CheckoutHead />
      <h1 className="text-center text-3xl font-black text-cookie-brown uppercase">
        {t(ui, 'checkoutTitle', lang)}
      </h1>

      <FramedSection className="flex flex-col gap-2">
        <h2 className="text-lg font-black text-cookie-brown uppercase">
          {t(ui, 'orderSummary', lang)}
        </h2>
        {lines.map((line) => (
          <div key={line.slug} className="flex items-center justify-between font-mono text-sm">
            <span className="text-cookie-charcoal/80">
              {line.name} x {line.quantity}
            </span>
            <span className="font-bold text-cookie-brown">
              {line.price * line.quantity} {t(ui, 'currency', lang)}
            </span>
          </div>
        ))}
        <div className="mt-2 flex items-center justify-between border-t-2 border-dashed border-cookie-charcoal/30 pt-2 font-mono text-sm">
          <span className="text-cookie-charcoal/70">{t(ui, 'total', lang)}</span>
          {promoValid ? (
            <span className="flex items-center gap-2">
              <span className="text-cookie-charcoal/40 line-through">
                {total} {t(ui, 'currency', lang)}
              </span>
              <span className="font-bold text-cookie-brown">
                {discountedTotal} {t(ui, 'currency', lang)}
              </span>
            </span>
          ) : (
            <span className="font-bold text-cookie-brown">
              {total} {t(ui, 'currency', lang)}
            </span>
          )}
        </div>

        {fulfillmentType === 'delivery' && deliveryQuote.status === 'ok' && (
          <div className="flex items-center justify-between font-mono text-sm">
            <span className="text-cookie-charcoal/70">{t(ui, 'deliveryFeeLabel', lang)}</span>
            <span className="font-bold text-cookie-brown">
              +{deliveryQuote.fee} {t(ui, 'currency', lang)}
            </span>
          </div>
        )}

        <label className="mt-2 flex flex-col gap-1">
          <span className="text-sm font-bold text-cookie-brown uppercase">
            {t(ui, 'promoCode', lang)}
          </span>
          <input
            type="text"
            value={promoCode}
            onChange={(event) => handlePromoCodeChange(event.target.value)}
            onBlur={handlePromoBlur}
            placeholder={t(ui, 'promoCodePlaceholder', lang)}
            className={`rounded-xl border bg-white px-4 py-2 text-cookie-charcoal ${
              promoError ? 'border-cookie-rust' : 'border-cookie-charcoal/20'
            }`}
          />
          {promoError && (
            <p className="text-xs font-bold text-cookie-rust">{t(ui, 'invalidPromoCode', lang)}</p>
          )}
        </label>
      </FramedSection>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-cookie-brown uppercase">
            {t(ui, 'fullName', lang)}
          </span>
          <input
            type="text"
            required
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            className="rounded-xl border border-cookie-charcoal/20 bg-white px-4 py-2 text-cookie-charcoal"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-cookie-brown uppercase">
            {t(ui, 'email', lang)}
          </span>
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            onBlur={() => setEmailTouched(true)}
            aria-invalid={emailTouched && email !== '' && !EMAIL_PATTERN.test(email)}
            className={`rounded-xl border bg-white px-4 py-2 text-cookie-charcoal ${
              emailTouched && email !== '' && !EMAIL_PATTERN.test(email)
                ? 'border-cookie-rust'
                : 'border-cookie-charcoal/20'
            }`}
          />
          {emailTouched && email !== '' && !EMAIL_PATTERN.test(email) && (
            <p className="text-xs font-bold text-cookie-rust">{t(ui, 'invalidEmail', lang)}</p>
          )}
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-cookie-brown uppercase">
            {t(ui, 'phone', lang)}
          </span>
          <div className="flex items-center gap-2 rounded-xl border border-cookie-charcoal/20 bg-white px-4 py-2">
            <span className="font-mono text-cookie-charcoal/60">+389</span>
            <input
              type="tel"
              inputMode="numeric"
              required
              value={phone}
              onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 8))}
              className="flex-1 text-cookie-charcoal outline-none"
            />
          </div>
        </label>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFulfillmentType('pickup')}
            className={`flex-1 rounded-xl border px-4 py-2 text-sm font-bold uppercase ${
              fulfillmentType === 'pickup'
                ? 'border-cookie-rust bg-cookie-rust text-cookie-cream'
                : 'border-cookie-charcoal/20 bg-white text-cookie-charcoal/70'
            }`}
          >
            {t(ui, 'fulfillmentPickup', lang)}
          </button>
          <button
            type="button"
            onClick={() => setFulfillmentType('delivery')}
            className={`flex-1 rounded-xl border px-4 py-2 text-sm font-bold uppercase ${
              fulfillmentType === 'delivery'
                ? 'border-cookie-rust bg-cookie-rust text-cookie-cream'
                : 'border-cookie-charcoal/20 bg-white text-cookie-charcoal/70'
            }`}
          >
            {t(ui, 'fulfillmentDelivery', lang)}
          </button>
        </div>

        {fulfillmentType === 'delivery' && (
          <div className="flex flex-col gap-1">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-bold text-cookie-brown uppercase">
                {t(ui, 'deliveryAddressLabel', lang)}
              </span>
              <input
                type="text"
                required
                value={deliveryQuery}
                onChange={(event) => handleDeliveryQueryChange(event.target.value)}
                placeholder={t(ui, 'deliveryAddressPlaceholder', lang)}
                className="rounded-xl border border-cookie-charcoal/20 bg-white px-4 py-2 text-cookie-charcoal"
              />
            </label>

            {suggestions.length > 0 && (
              <ul className="flex flex-col overflow-hidden rounded-xl border border-cookie-charcoal/20 bg-white">
                {suggestions.map((suggestion) => (
                  <li key={suggestion.mapboxId}>
                    <button
                      type="button"
                      onClick={() => handleSelectSuggestion(suggestion)}
                      className="w-full px-4 py-2 text-left text-sm text-cookie-charcoal hover:bg-cookie-cream/60"
                    >
                      {suggestion.address}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {deliveryQuote.status === 'checking' && (
              <p className="text-xs font-bold text-cookie-charcoal/60">
                {t(ui, 'deliveryChecking', lang)}
              </p>
            )}
            {deliveryQuote.status === 'ok' && (
              <p className="text-xs font-bold text-cookie-brown">
                {t(ui, 'deliveryFeeResult', lang)
                  .replace('{fee}', String(deliveryQuote.fee))
                  .replace('{km}', deliveryQuote.distanceKm.toFixed(1))}
              </p>
            )}
            {(deliveryQuote.status === 'not_found' || deliveryQuote.status === 'error') && (
              <p className="text-xs font-bold text-cookie-charcoal/60">
                {t(ui, 'deliveryNotFoundNotice', lang)}
              </p>
            )}
            {deliveryQuote.status === 'out_of_zone' && (
              <p className="text-xs font-bold text-cookie-rust">
                {t(ui, 'deliveryOutOfZoneNotice', lang)}
              </p>
            )}

            {selected && <DeliveryMapPreview lat={selected.lat} lng={selected.lng} />}
          </div>
        )}

        <div className="flex flex-col gap-4 sm:flex-row">
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-sm font-bold text-cookie-brown uppercase">
              {t(ui, fulfillmentType === 'delivery' ? 'deliveryDate' : 'pickupDate', lang)}
            </span>
            <DatePicker
              value={date}
              onChange={handleDateChange}
              min={minDate}
              lang={lang}
              placeholder={t(ui, 'selectDate', lang)}
            />
          </label>

          <label className="flex flex-1 flex-col gap-1">
            <span className="text-sm font-bold text-cookie-brown uppercase">
              {t(ui, fulfillmentType === 'delivery' ? 'deliveryTime' : 'pickupTime', lang)}
            </span>
            <TimeSelect
              value={time}
              onChange={setTime}
              options={availableTimes}
              disabled={!date || availableTimes.length === 0}
              placeholder={t(ui, 'selectTime', lang)}
            />
          </label>
        </div>

        {date && availableTimes.length === 0 && (
          <p className="text-sm font-bold text-cookie-rust">{t(ui, 'noTimesAvailable', lang)}</p>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold text-cookie-brown uppercase">
            {t(ui, 'orderNotes', lang)}
          </span>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value.slice(0, NOTES_MAX_LENGTH))}
            maxLength={NOTES_MAX_LENGTH}
            placeholder={t(ui, 'orderNotesPlaceholder', lang)}
            className="h-24 resize-none overflow-y-auto rounded-xl border border-cookie-charcoal/20 bg-white px-4 py-2 text-cookie-charcoal placeholder:text-cookie-charcoal/40"
          />
        </label>

        <div className="flex flex-col items-center gap-1 rounded-xl border-2 border-cookie-rust bg-cookie-cream/60 px-4 py-3 text-center text-sm">
          {fulfillmentType === 'pickup' ? (
            <span className="font-bold text-cookie-brown uppercase">
              {t(ui, 'pickupAddressLabel', lang)}: {PICKUP_ADDRESS}
            </span>
          ) : (
            <span className="font-bold text-cookie-brown uppercase">
              {t(ui, 'deliveryAddressLabel', lang)}: {selected?.address || '-'}
            </span>
          )}
          <span className="font-bold text-cookie-brown uppercase">
            {t(ui, fulfillmentType === 'delivery' ? 'deliveryCashPaymentNotice' : 'cashPaymentNotice', lang)}
          </span>
        </div>

        {submitError && (
          <p className="text-sm font-bold text-cookie-rust">{t(ui, 'orderSubmitError', lang)}</p>
        )}

        <button
          type="submit"
          disabled={!date || !time || submitting || deliveryBlocked}
          className="rounded-full bg-cookie-rust px-6 py-3 text-sm font-bold text-cookie-cream uppercase disabled:opacity-50"
        >
          {submitting ? t(ui, 'placingOrder', lang) : t(ui, 'placeOrder', lang)}
        </button>
      </form>
    </section>
  )
}

export default Checkout
