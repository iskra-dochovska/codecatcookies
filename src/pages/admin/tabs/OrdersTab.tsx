import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../../../lib/supabaseClient'
import { formatDen } from '../../../lib/format'
import { useClickOutside } from '../../../hooks/useClickOutside'
import ConfirmModal from '../ConfirmModal'
import DatePicker from '../../../components/DatePicker'
import TimeSelect from '../../../components/TimeSelect'
import {
  effectiveTotal,
  formatPickupCell,
  orderProfit,
  packagingCost,
  type OrderPackagingRow,
  type OrderRow,
  type OrderStatus,
} from '../orders'
import { calculateDiscount, type DiscountScope, type DiscountType } from '../../../lib/discount'

type PackagingItem = { id: string; name: string; price: number }

type CookieOption = { slug: string; name: string; price: number; production_cost: number }

type PromoOption = {
  code: string
  discount_type: DiscountType
  discount_scope: DiscountScope
  discount_value: number
}

type OrderLineDraft = { slug: string; quantity: string }

type SortKey = 'customer' | 'pickup' | 'total'

const PAGE_SIZE = 10

function orderComparator(key: SortKey, direction: 'asc' | 'desc') {
  const sign = direction === 'asc' ? 1 : -1
  return (a: OrderRow, b: OrderRow) => {
    if (key === 'customer') return a.full_name.localeCompare(b.full_name) * sign
    if (key === 'pickup') {
      return `${a.pickup_date} ${a.pickup_time}`.localeCompare(`${b.pickup_date} ${b.pickup_time}`) * sign
    }
    return (effectiveTotal(a) - effectiveTotal(b)) * sign
  }
}

function SortIcon({ direction }: { direction: 'asc' | 'desc' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-3 w-3 transition-transform ${direction === 'desc' ? 'rotate-180' : ''}`}
      aria-hidden="true"
    >
      <polyline points="18 15 12 9 6 15" />
    </svg>
  )
}

function SortableHeader({
  label,
  sortKey,
  activeKey,
  direction,
  onSort,
}: {
  label: string
  sortKey: SortKey
  activeKey: SortKey | null
  direction: 'asc' | 'desc'
  onSort: (key: SortKey) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      className="inline-flex items-center gap-1 uppercase"
    >
      {label}
      {activeKey === sortKey && <SortIcon direction={direction} />}
    </button>
  )
}

function pad(value: number) {
  return value.toString().padStart(2, '0')
}

const TIME_SLOTS = (() => {
  const slots: string[] = []
  for (let minutes = 8 * 60; minutes <= 20 * 60; minutes += 30) {
    slots.push(`${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`)
  }
  return slots
})()

function todayISODate() {
  const now = new Date()
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const MIN_PICKUP_DATE = todayISODate()

type ItemOption = { key: string; label: string }

function ItemSelect({
  value,
  onChange,
  options,
  placeholder = 'Select',
  className = '',
}: {
  value: string
  onChange: (value: string) => void
  options: ItemOption[]
  placeholder?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  useClickOutside(containerRef, () => setOpen(false), open)

  const selected = options.find((option) => option.key === value)
  const query = search.trim().toLowerCase()
  const filteredOptions = query
    ? options.filter((option) => option.label.toLowerCase().includes(query))
    : options

  function toggleOpen() {
    setOpen((current) => {
      const next = !current
      if (next) {
        setSearch('')
        requestAnimationFrame(() => searchRef.current?.focus())
      }
      return next
    })
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={toggleOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-1.5 text-left text-sm text-cookie-charcoal transition-colors hover:border-cookie-charcoal/40 ${
          open ? 'border-cookie-rust' : 'border-cookie-charcoal/20'
        }`}
      >
        <span className="truncate">{selected ? selected.label : placeholder}</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-3.5 w-3.5 shrink-0 text-cookie-charcoal/50 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-cookie-charcoal/20 bg-white shadow-lg">
          <input
            ref={searchRef}
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpen(false)
            }}
            placeholder="Search..."
            className="w-full border-b border-cookie-charcoal/10 px-2.5 py-1.5 text-sm text-cookie-charcoal outline-none"
          />
          <div role="listbox" className="max-h-[8.5rem] overflow-y-auto p-1">
            {filteredOptions.length === 0 ? (
              <p className="px-2.5 py-1.5 text-sm text-cookie-charcoal/50">No matches</p>
            ) : (
              filteredOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  role="option"
                  aria-selected={option.key === value}
                  onClick={() => {
                    onChange(option.key)
                    setOpen(false)
                  }}
                  className={`block w-full truncate rounded-md px-2.5 py-1.5 text-left text-sm ${
                    option.key === value
                      ? 'bg-cookie-rust font-bold text-cookie-cream'
                      : 'text-cookie-charcoal hover:bg-cookie-cream'
                  }`}
                >
                  {option.label}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function PackagingRowEditor({
  itemId,
  quantity,
  packagingItems,
  onItemChange,
  onQuantityChange,
}: {
  itemId: string
  quantity: string
  packagingItems: PackagingItem[]
  onItemChange: (value: string) => void
  onQuantityChange: (value: string) => void
}) {
  return (
    <>
      <ItemSelect
        value={itemId}
        onChange={onItemChange}
        options={packagingItems.map((item) => ({
          key: item.id,
          label: `${item.name} (${formatDen(item.price)} den)`,
        }))}
        placeholder="Select item"
        className="min-w-0 flex-1"
      />
      <input
        type="number"
        min="1"
        step="1"
        value={quantity}
        onChange={(event) => onQuantityChange(event.target.value)}
        className="w-16 rounded-lg border border-cookie-charcoal/20 bg-white px-2 py-1.5 text-sm text-cookie-charcoal [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </>
  )
}

function PackagingEditor({
  order,
  packagingItems,
  onAdd,
  onEdit,
  onRemove,
}: {
  order: OrderRow
  packagingItems: PackagingItem[]
  onAdd: (orderId: string, packagingItemId: string, quantity: number) => Promise<void>
  onEdit: (orderId: string, rowId: string, packagingItemId: string, quantity: number) => Promise<void>
  onRemove: (orderId: string, rowId: string) => Promise<void>
}) {
  const [itemId, setItemId] = useState(packagingItems[0]?.id ?? '')
  const [quantity, setQuantity] = useState('1')
  const [editingRowId, setEditingRowId] = useState<string | null>(null)
  const [editItemId, setEditItemId] = useState('')
  const [editQuantity, setEditQuantity] = useState('')

  async function handleAdd() {
    const parsed = Number(quantity)
    if (!itemId || !Number.isFinite(parsed) || parsed <= 0) return
    await onAdd(order.id, itemId, parsed)
    setQuantity('1')
  }

  function startEdit(row: OrderPackagingRow) {
    setEditingRowId(row.id)
    setEditItemId(row.packaging_item_id ?? packagingItems[0]?.id ?? '')
    setEditQuantity(String(row.quantity))
  }

  async function handleSaveEdit(rowId: string) {
    const parsed = Number(editQuantity)
    if (!editItemId || !Number.isFinite(parsed) || parsed <= 0) return
    await onEdit(order.id, rowId, editItemId, parsed)
    setEditingRowId(null)
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-cookie-charcoal/10 bg-cookie-cream/40 p-3">
      {order.order_packaging.length === 0 ? (
        <p className="text-xs text-cookie-charcoal/50">No packaging used yet.</p>
      ) : (
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-[11px] font-bold text-cookie-charcoal/50 uppercase">
              <th className="py-1 pr-2">Item</th>
              <th className="py-1 pr-2">Qty</th>
              <th className="py-1 pr-2">Unit price</th>
              <th className="py-1 pr-2">Subtotal</th>
              <th className="py-1" />
            </tr>
          </thead>
          <tbody>
            {order.order_packaging.map((row) =>
              editingRowId === row.id ? (
                <tr key={row.id}>
                  <td className="py-1 pr-2" colSpan={3}>
                    <div className="flex items-center gap-2">
                      <PackagingRowEditor
                        itemId={editItemId}
                        quantity={editQuantity}
                        packagingItems={packagingItems}
                        onItemChange={setEditItemId}
                        onQuantityChange={setEditQuantity}
                      />
                    </div>
                  </td>
                  <td className="py-1 pr-2" colSpan={2}>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(row.id)}
                        aria-label="Save packaging item"
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-cookie-rust text-cookie-cream"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRowId(null)}
                        aria-label="Cancel"
                        className="flex h-6 w-6 items-center justify-center rounded-full border border-cookie-charcoal/30 text-cookie-charcoal/60"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3 w-3"
                          aria-hidden="true"
                        >
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={row.id}>
                  <td className="py-1 pr-2 font-bold text-cookie-brown">{row.packaging_item_name}</td>
                  <td className="py-1 pr-2 font-mono text-cookie-charcoal/70">{row.quantity}</td>
                  <td className="py-1 pr-2 font-mono text-cookie-charcoal/70">
                    {formatDen(row.unit_price)} den
                  </td>
                  <td className="py-1 pr-2 font-mono text-cookie-charcoal/70">
                    {formatDen(row.quantity * row.unit_price)} den
                  </td>
                  <td className="py-1">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(row)}
                        aria-label="Edit packaging item"
                        title="Edit"
                        className="text-cookie-charcoal/50 hover:text-cookie-brown"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3 w-3"
                          aria-hidden="true"
                        >
                          <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove(order.id, row.id)}
                        aria-label="Remove packaging item"
                        title="Remove"
                        className="text-cookie-charcoal/50 hover:text-cookie-rust"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-3 w-3"
                          aria-hidden="true"
                        >
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}

      {packagingItems.length === 0 ? (
        <p className="text-xs text-cookie-charcoal/50">
          No packaging items defined yet - add some in the Costs tab.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <PackagingRowEditor
            itemId={itemId}
            quantity={quantity}
            packagingItems={packagingItems}
            onItemChange={setItemId}
            onQuantityChange={setQuantity}
          />
          <button
            type="button"
            onClick={handleAdd}
            className="flex-none rounded-full bg-cookie-rust px-3 py-1 text-xs font-bold text-cookie-cream uppercase"
          >
            Add
          </button>
        </div>
      )}
    </div>
  )
}

function PackagingModal({
  order,
  packagingItems,
  onAdd,
  onEdit,
  onRemove,
  onClose,
}: {
  order: OrderRow
  packagingItems: PackagingItem[]
  onAdd: (orderId: string, packagingItemId: string, quantity: number) => Promise<void>
  onEdit: (orderId: string, rowId: string, packagingItemId: string, quantity: number) => Promise<void>
  onRemove: (orderId: string, rowId: string) => Promise<void>
  onClose: () => void
}) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-6" onClick={onClose}>
      <div
        className="w-full max-w-2xl rounded-lg border border-cookie-charcoal/15 bg-white p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-cookie-charcoal/60 uppercase">Packaging</p>
            <p className="font-bold text-cookie-brown">{order.full_name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-cookie-charcoal/50 hover:text-cookie-rust"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <PackagingEditor
          order={order}
          packagingItems={packagingItems}
          onAdd={onAdd}
          onEdit={onEdit}
          onRemove={onRemove}
        />
      </div>
    </div>,
    document.body,
  )
}

type OrderFormPayload = {
  fullName: string
  email: string
  phone: string
  pickupDate: string
  pickupTime: string
  notes: string
  promoCode: string
  lines: { slug: string; quantity: number }[]
}

type OrderFormInitial = {
  fullName: string
  email: string
  phone: string
  pickupDate: string
  pickupTime: string
  notes: string
  promoCode: string
  lines: OrderLineDraft[]
}

function OrderFormModal({
  mode,
  cookieOptions,
  promoCodes,
  initial,
  merchSubtotal = 0,
  onSubmit,
  onClose,
}: {
  mode: 'create' | 'edit'
  cookieOptions: CookieOption[]
  promoCodes: PromoOption[]
  initial?: OrderFormInitial
  merchSubtotal?: number
  onSubmit: (payload: OrderFormPayload) => Promise<string | null>
  onClose: () => void
}) {
  const [fullName, setFullName] = useState(initial?.fullName ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [pickupDate, setPickupDate] = useState(initial?.pickupDate ?? '')
  const [pickupTime, setPickupTime] = useState(initial?.pickupTime ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [promoCode, setPromoCode] = useState(initial?.promoCode ?? '')
  const [lines, setLines] = useState<OrderLineDraft[]>(
    initial?.lines ?? [{ slug: cookieOptions[0]?.slug ?? '', quantity: '1' }],
  )
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function updateLine(index: number, patch: Partial<OrderLineDraft>) {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  }

  function addLine() {
    setLines((prev) => [...prev, { slug: cookieOptions[0]?.slug ?? '', quantity: '1' }])
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index))
  }

  const cookieTotal = lines.reduce((sum, line) => {
    const cookie = cookieOptions.find((option) => option.slug === line.slug)
    const quantity = Number(line.quantity)
    return cookie && Number.isFinite(quantity) ? sum + cookie.price * quantity : sum
  }, 0)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting) return
    setError('')

    const parsedLines = lines
      .map((line) => ({ slug: line.slug, quantity: Number(line.quantity) }))
      .filter((line) => line.slug && Number.isFinite(line.quantity) && line.quantity > 0)

    if (
      !fullName.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !pickupDate ||
      !pickupTime ||
      parsedLines.length === 0
    ) {
      setError('Fill in customer info, pickup, and at least one cookie line.')
      return
    }

    setSubmitting(true)
    const message = await onSubmit({
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      pickupDate,
      pickupTime,
      notes: notes.trim(),
      promoCode,
      lines: parsedLines,
    })
    setSubmitting(false)
    if (message) setError(message)
    else onClose()
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-6" onClick={onClose}>
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-lg border border-cookie-charcoal/15 bg-white p-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <p className="text-lg font-bold text-cookie-brown">{mode === 'create' ? 'New order' : 'Edit order'}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-cookie-charcoal/50 hover:text-cookie-rust"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-bold text-cookie-charcoal/60 uppercase">
              Full name
              <input
                type="text"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                className="rounded-lg border border-cookie-charcoal/20 bg-white px-2 py-1.5 text-sm font-normal normal-case text-cookie-charcoal"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-cookie-charcoal/60 uppercase">
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="rounded-lg border border-cookie-charcoal/20 bg-white px-2 py-1.5 text-sm font-normal normal-case text-cookie-charcoal"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-cookie-charcoal/60 uppercase">
              Phone
              <div className="flex items-center gap-1 rounded-lg border border-cookie-charcoal/20 bg-white px-2 py-1.5">
                <span className="font-mono text-sm font-normal text-cookie-charcoal/50">+389</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 8))}
                  className="w-full text-sm font-normal normal-case text-cookie-charcoal outline-none"
                />
              </div>
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-cookie-charcoal/60 uppercase">
              Pickup date
              <DatePicker
                value={pickupDate}
                onChange={setPickupDate}
                min={MIN_PICKUP_DATE}
                lang="en"
                align="right"
                placeholder="Select date"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-cookie-charcoal/60 uppercase">
              Pickup time
              <TimeSelect
                value={pickupTime}
                onChange={setPickupTime}
                options={TIME_SLOTS}
                disabled={false}
                placeholder="Select time"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-bold text-cookie-charcoal/60 uppercase">
            Notes
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="h-16 resize-none rounded-lg border border-cookie-charcoal/20 bg-white px-2 py-1.5 text-sm font-normal normal-case text-cookie-charcoal"
            />
          </label>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-bold text-cookie-charcoal/60 uppercase">Cookies</p>
            {lines.map((line, index) => (
              <div key={index} className="flex flex-wrap items-center gap-2">
                <ItemSelect
                  value={line.slug}
                  onChange={(value) => updateLine(index, { slug: value })}
                  options={cookieOptions.map((option) => ({
                    key: option.slug,
                    label: `${option.name} (${formatDen(option.price)} den)`,
                  }))}
                  placeholder="Select cookie"
                  className="min-w-0 flex-1"
                />
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={line.quantity}
                  onChange={(event) => updateLine(index, { quantity: event.target.value })}
                  className="w-16 rounded-lg border border-cookie-charcoal/20 bg-white px-2 py-1.5 text-sm text-cookie-charcoal [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeLine(index)}
                    aria-label="Remove cookie line"
                    className="flex-none text-cookie-charcoal/50 hover:text-cookie-rust"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-3 w-3"
                      aria-hidden="true"
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={addLine}
              className="self-start rounded-full border border-cookie-charcoal/20 px-3 py-1 text-xs font-bold text-cookie-charcoal/70 uppercase"
            >
              + Add cookie
            </button>
          </div>

          <label className="flex flex-col gap-1 text-xs font-bold text-cookie-charcoal/60 uppercase">
            Promo code
            <select
              value={promoCode}
              onChange={(event) => setPromoCode(event.target.value)}
              className="rounded-lg border border-cookie-charcoal/20 bg-white px-2 py-1.5 text-sm font-normal normal-case text-cookie-charcoal"
            >
              <option value="">None</option>
              {promoCode && !promoCodes.some((promo) => promo.code === promoCode) && (
                <option value={promoCode}>{promoCode}</option>
              )}
              {promoCodes.map((promo) => (
                <option key={promo.code} value={promo.code}>
                  {promo.code}
                </option>
              ))}
            </select>
          </label>

          {merchSubtotal > 0 ? (
            <div className="flex flex-col gap-1 border-t border-dashed border-cookie-charcoal/20 pt-2 font-mono text-sm">
              <div className="flex items-center justify-between">
                <span className="text-cookie-charcoal/60">Cookie total</span>
                <span className="font-bold text-cookie-brown">{formatDen(cookieTotal)} den</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-cookie-charcoal/60">Merch (not editable here)</span>
                <span className="font-bold text-cookie-brown">{formatDen(merchSubtotal)} den</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-cookie-charcoal/60">Order total</span>
                <span className="font-bold text-cookie-brown">{formatDen(cookieTotal + merchSubtotal)} den</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between border-t border-dashed border-cookie-charcoal/20 pt-2 font-mono text-sm">
              <span className="text-cookie-charcoal/60">Total</span>
              <span className="font-bold text-cookie-brown">{formatDen(cookieTotal)} den</span>
            </div>
          )}

          {error && <p className="text-sm font-bold text-cookie-rust">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-cookie-rust px-4 py-2 text-xs font-bold text-cookie-cream uppercase disabled:opacity-50"
          >
            {submitting
              ? mode === 'create'
                ? 'Creating...'
                : 'Saving...'
              : mode === 'create'
                ? 'Create order'
                : 'Save changes'}
          </button>
        </form>
      </div>
    </div>,
    document.body,
  )
}

function EditOrderIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    </svg>
  )
}

function OrderActionButtons({
  order,
  onEdit,
  onMarkCompleted,
  onDelete,
}: {
  order: OrderRow
  onEdit: (order: OrderRow) => void
  onMarkCompleted: (id: string) => void
  onDelete: (order: OrderRow) => void
}) {
  return (
    <>
      <button
        type="button"
        onClick={() => onEdit(order)}
        aria-label="Edit order"
        title="Edit order"
        className="text-cookie-charcoal/60 hover:text-cookie-brown"
      >
        <EditOrderIcon />
      </button>
      {order.status === 'pending' ? (
        <button
          type="button"
          onClick={() => onMarkCompleted(order.id)}
          aria-label="Mark completed"
          title="Mark completed"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-cookie-rust text-cookie-cream"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onDelete(order)}
          aria-label="Delete order"
          title="Delete order"
          className="text-cookie-charcoal/60 hover:text-cookie-rust"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <line x1="10" y1="11" x2="10" y2="17" />
            <line x1="14" y1="11" x2="14" y2="17" />
          </svg>
        </button>
      )}
    </>
  )
}

function DeliveryInfo({
  order,
  onFeeChange,
}: {
  order: OrderRow
  onFeeChange: (id: string, fee: number) => void
}) {
  if (order.fulfillment_type !== 'delivery') return null
  return (
    <div className="flex flex-col gap-0.5 text-xs text-cookie-charcoal/50">
      <span className="truncate">
        Delivery: {order.delivery_address}
        {order.delivery_distance_km != null ? ` · ${order.delivery_distance_km.toFixed(1)} km` : ' · unconfirmed'}
      </span>
      <label className="flex items-center gap-1">
        Fee
        <input
          type="number"
          min={0}
          defaultValue={order.delivery_fee}
          onBlur={(event) => {
            const value = Number(event.target.value)
            if (Number.isFinite(value) && value !== order.delivery_fee) {
              onFeeChange(order.id, Math.max(0, Math.round(value)))
            }
          }}
          className="w-16 rounded-lg border border-cookie-charcoal/20 bg-white px-1.5 py-0.5 font-mono text-xs"
        />
        den
      </label>
    </div>
  )
}

function OrderCard({
  order,
  showPackaging,
  promoCodes,
  onPromoChange,
  onEdit,
  onMarkCompleted,
  onDelete,
  onOpenPackaging,
  onDeliveryFeeChange,
}: {
  order: OrderRow
  showPackaging: boolean
  promoCodes: PromoOption[]
  onPromoChange: (id: string, code: string) => void
  onEdit: (order: OrderRow) => void
  onMarkCompleted: (id: string) => void
  onDelete: (order: OrderRow) => void
  onOpenPackaging: (id: string) => void
  onDeliveryFeeChange: (id: string, fee: number) => void
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-cookie-charcoal/15 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-bold text-cookie-brown">{order.full_name}</p>
          <p className="text-xs text-cookie-charcoal/50">+389{order.phone}</p>
          <p className="truncate text-xs text-cookie-charcoal/50">{order.email}</p>
        </div>
        <div className="flex flex-none items-center gap-2">
          <OrderActionButtons order={order} onEdit={onEdit} onMarkCompleted={onMarkCompleted} onDelete={onDelete} />
        </div>
      </div>

      <p className="text-sm text-cookie-charcoal/70">
        {formatPickupCell(order.pickup_date, order.pickup_time)}
      </p>

      <DeliveryInfo order={order} onFeeChange={onDeliveryFeeChange} />

      <div className="flex flex-col gap-0.5 text-sm text-cookie-charcoal/70">
        {order.order_items.map((item) => (
          <p key={item.id}>
            {item.cookie_name} x{item.quantity}
          </p>
        ))}
        {order.order_merch_items.map((item) => (
          <p key={item.id}>
            {item.merch_name} x{item.quantity}
          </p>
        ))}
      </div>

      {order.notes && (
        <p className="rounded-lg bg-cookie-cream/60 px-2.5 py-1.5 text-sm whitespace-pre-wrap text-cookie-charcoal/70">
          {order.notes}
        </p>
      )}

      <label className="flex items-center gap-2 text-xs font-bold text-cookie-charcoal/60 uppercase">
        Promo
        <select
          value={order.promo_code ?? ''}
          onChange={(event) => onPromoChange(order.id, event.target.value)}
          aria-label="Promo code"
          className="rounded-lg border border-cookie-charcoal/20 bg-white px-2 py-1 font-mono text-xs normal-case"
        >
          <option value="">None</option>
          {order.promo_code && !promoCodes.some((promo) => promo.code === order.promo_code) && (
            <option value={order.promo_code}>{order.promo_code}</option>
          )}
          {promoCodes.map((promo) => (
            <option key={promo.code} value={promo.code}>
              {promo.code}
            </option>
          ))}
        </select>
        {order.discount && (
          <span className="font-mono text-cookie-charcoal/50 normal-case">(-{order.discount_amount} den)</span>
        )}
      </label>

      <div className="flex items-center justify-between border-t border-dashed border-cookie-charcoal/15 pt-2">
        <span className="text-xs font-bold text-cookie-charcoal/50 uppercase">Total</span>
        <span className="font-mono font-bold text-cookie-brown">{effectiveTotal(order)} den</span>
      </div>

      {showPackaging && (
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-cookie-charcoal/50 uppercase">Profit</span>
          <span className="font-mono font-bold text-cookie-brown">{formatDen(orderProfit(order))} den</span>
        </div>
      )}

      {showPackaging && (
        <button
          type="button"
          onClick={() => onOpenPackaging(order.id)}
          className="w-full rounded-full border border-cookie-charcoal/20 px-3 py-1.5 font-mono text-xs font-bold text-cookie-charcoal/70 uppercase"
        >
          Packaging: {formatDen(packagingCost(order))} den
        </button>
      )}
    </div>
  )
}

function OrdersTab({
  orders,
  setOrders,
}: {
  orders: OrderRow[]
  setOrders: React.Dispatch<React.SetStateAction<OrderRow[]>>
}) {
  const [statusFilter, setStatusFilter] = useState<OrderStatus>('pending')
  const [confirmDelete, setConfirmDelete] = useState<OrderRow | null>(null)
  const [packagingOrderId, setPackagingOrderId] = useState<string | null>(null)
  const [packagingItems, setPackagingItems] = useState<PackagingItem[]>([])
  const [cookieOptions, setCookieOptions] = useState<CookieOption[]>([])
  const [promoCodes, setPromoCodes] = useState<PromoOption[]>([])
  const [showNewOrder, setShowNewOrder] = useState(false)
  const [editingOrder, setEditingOrder] = useState<OrderRow | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortKey, setSortKey] = useState<SortKey | null>('pickup')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [currentPage, setCurrentPage] = useState(1)
  const packagingOrder = orders.find((order) => order.id === packagingOrderId) ?? null

  const statusOrders = orders.filter((order) => order.status === statusFilter)

  const query = searchQuery.trim().toLowerCase()
  const searchedOrders = query
    ? statusOrders.filter(
        (order) =>
          order.full_name.toLowerCase().includes(query) ||
          order.email.toLowerCase().includes(query) ||
          order.phone.includes(query),
      )
    : statusOrders

  const sortedOrders = sortKey ? [...searchedOrders].sort(orderComparator(sortKey, sortDirection)) : searchedOrders

  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / PAGE_SIZE))
  const page = Math.min(currentPage, totalPages)
  const pageOrders = sortedOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  function handleSort(key: SortKey) {
    setCurrentPage(1)
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDirection('asc')
    }
  }

  useEffect(() => {
    supabase
      .from('packaging_items')
      .select('id, name, price')
      .order('name')
      .then(({ data }) => setPackagingItems((data as PackagingItem[] | null) ?? []))

    supabase
      .from('cookies')
      .select('slug, name, price, production_cost')
      .order('name')
      .then(({ data }) => setCookieOptions((data as CookieOption[] | null) ?? []))

    supabase
      .from('promo_codes')
      .select('code, discount_type, discount_scope, discount_value')
      .eq('active', true)
      .order('code')
      .then(({ data }) => setPromoCodes((data as PromoOption[] | null) ?? []))
  }, [])

  async function createOrder(payload: OrderFormPayload) {
    const orderItems = payload.lines.flatMap((line) => {
      const cookie = cookieOptions.find((option) => option.slug === line.slug)
      if (!cookie) return []
      return [
        {
          cookie_slug: cookie.slug,
          cookie_name: cookie.name,
          quantity: line.quantity,
          unit_price: cookie.price,
          unit_cost: cookie.production_cost,
        },
      ]
    })
    if (orderItems.length === 0) return 'Could not create order.'

    const total = orderItems.reduce((sum, item) => sum + item.quantity * item.unit_price, 0)

    const { data: result, error } = await supabase.rpc('create_order', {
      order_data: {
        full_name: payload.fullName,
        email: payload.email,
        phone: payload.phone,
        pickup_date: payload.pickupDate,
        pickup_time: payload.pickupTime,
        notes: payload.notes || null,
        total,
      },
      items: orderItems,
      promo_code: payload.promoCode.trim() || null,
    })

    const orderId = (result as { order_id?: string } | null)?.order_id
    if (error) {
      if (error.message?.includes('invalid_promo_code')) return 'That promo code is invalid or no longer active.'
      return 'Could not create order.'
    }
    if (!orderId) return 'Could not create order.'

    const { data: fullOrder, error: fetchError } = await supabase
      .from('orders')
      .select('*, order_items(*), order_merch_items(*), order_packaging(*)')
      .eq('id', orderId)
      .single()

    if (fetchError || !fullOrder) return 'Order created but failed to load.'

    setOrders((prev) => [fullOrder as OrderRow, ...prev])
    return null
  }

  async function updateOrder(orderId: string, payload: OrderFormPayload) {
    const order = orders.find((candidate) => candidate.id === orderId)
    if (!order) return 'Order not found.'

    const cookieLines = payload.lines.flatMap((line) => {
      const cookie = cookieOptions.find((option) => option.slug === line.slug)
      if (!cookie) return []
      return [
        {
          cookie_slug: cookie.slug,
          cookie_name: cookie.name,
          quantity: line.quantity,
          unit_price: cookie.price,
          unit_cost: cookie.production_cost,
        },
      ]
    })
    if (cookieLines.length === 0) return 'Could not save order.'

    const cookieTotal = cookieLines.reduce((sum, item) => sum + item.quantity * item.unit_price, 0)
    const merchTotal = order.order_merch_items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0)
    const total = cookieTotal + merchTotal

    const trimmedCode = payload.promoCode.trim()
    let discount = false
    let discountAmount = 0
    let resolvedCode: string | null = null
    if (trimmedCode) {
      const promo = promoCodes.find((candidate) => candidate.code === trimmedCode)
      if (!promo) return 'That promo code is invalid or no longer active.'
      discount = true
      resolvedCode = promo.code
      discountAmount = calculateDiscount(
        {
          discountType: promo.discount_type,
          discountScope: promo.discount_scope,
          discountValue: promo.discount_value,
        },
        [
          ...cookieLines.map((item) => ({ price: item.unit_price, quantity: item.quantity })),
          ...order.order_merch_items.map((item) => ({ price: item.unit_price, quantity: item.quantity })),
        ],
      )
    }

    const { error: updateError } = await supabase
      .from('orders')
      .update({
        full_name: payload.fullName,
        email: payload.email,
        phone: payload.phone,
        pickup_date: payload.pickupDate,
        pickup_time: payload.pickupTime,
        notes: payload.notes || null,
        total,
        discount,
        discount_amount: discountAmount,
        promo_code: resolvedCode,
      })
      .eq('id', orderId)
    if (updateError) return 'Could not save order.'

    const { error: deleteError } = await supabase.from('order_items').delete().eq('order_id', orderId)
    if (deleteError) return 'Could not save order.'

    const { error: insertError } = await supabase
      .from('order_items')
      .insert(cookieLines.map((item) => ({ order_id: orderId, ...item })))
    if (insertError) return 'Could not save order.'

    const previousCode = order.promo_code
    if (previousCode !== resolvedCode) {
      if (previousCode) await adjustPromoUses(previousCode, -1)
      if (resolvedCode) await adjustPromoUses(resolvedCode, 1)
    }

    const { data: fullOrder, error: fetchError } = await supabase
      .from('orders')
      .select('*, order_items(*), order_merch_items(*), order_packaging(*)')
      .eq('id', orderId)
      .single()
    if (fetchError || !fullOrder) return 'Order saved but failed to reload.'

    setOrders((prev) => prev.map((candidate) => (candidate.id === orderId ? (fullOrder as OrderRow) : candidate)))
    return null
  }

  async function addPackaging(orderId: string, packagingItemId: string, quantity: number) {
    const item = packagingItems.find((candidate) => candidate.id === packagingItemId)
    if (!item) return
    const { data, error } = await supabase
      .from('order_packaging')
      .insert({
        order_id: orderId,
        packaging_item_id: item.id,
        packaging_item_name: item.name,
        quantity,
        unit_price: item.price,
      })
      .select()
      .single()
    if (!error && data) {
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId
            ? { ...order, order_packaging: [...order.order_packaging, data as OrderPackagingRow] }
            : order,
        ),
      )
    }
  }

  async function editPackaging(orderId: string, rowId: string, packagingItemId: string, quantity: number) {
    const item = packagingItems.find((candidate) => candidate.id === packagingItemId)
    if (!item) return
    const { error } = await supabase
      .from('order_packaging')
      .update({
        packaging_item_id: item.id,
        packaging_item_name: item.name,
        quantity,
        unit_price: item.price,
      })
      .eq('id', rowId)
    if (!error) {
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId
            ? {
                ...order,
                order_packaging: order.order_packaging.map((row) =>
                  row.id === rowId
                    ? {
                        ...row,
                        packaging_item_id: item.id,
                        packaging_item_name: item.name,
                        quantity,
                        unit_price: item.price,
                      }
                    : row,
                ),
              }
            : order,
        ),
      )
    }
  }

  async function removePackaging(orderId: string, rowId: string) {
    const { error } = await supabase.from('order_packaging').delete().eq('id', rowId)
    if (!error) {
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId
            ? { ...order, order_packaging: order.order_packaging.filter((row) => row.id !== rowId) }
            : order,
        ),
      )
    }
  }

  async function markCompleted(id: string) {
    const { error } = await supabase.from('orders').update({ status: 'completed' }).eq('id', id)
    if (!error) {
      setOrders((prev) =>
        prev.map((order) => (order.id === id ? { ...order, status: 'completed' } : order)),
      )
    }
  }

  async function setOrderDeliveryFee(id: string, fee: number) {
    const { error } = await supabase.from('orders').update({ delivery_fee: fee }).eq('id', id)
    if (!error) {
      setOrders((prev) => prev.map((order) => (order.id === id ? { ...order, delivery_fee: fee } : order)))
    }
  }

  async function adjustPromoUses(code: string, delta: number) {
    const { data } = await supabase.from('promo_codes').select('id, uses').eq('code', code).single()
    if (!data) return
    await supabase.from('promo_codes').update({ uses: Math.max(0, data.uses + delta) }).eq('id', data.id)
  }

  async function setOrderPromo(id: string, code: string) {
    const order = orders.find((candidate) => candidate.id === id)
    if (!order) return

    const previousCode = order.promo_code

    let updates: { discount: boolean; discount_amount: number; promo_code: string | null }
    if (!code) {
      updates = { discount: false, discount_amount: 0, promo_code: null }
    } else {
      const promo = promoCodes.find((candidate) => candidate.code === code)
      if (!promo) return
      const amount = calculateDiscount(
        {
          discountType: promo.discount_type,
          discountScope: promo.discount_scope,
          discountValue: promo.discount_value,
        },
        order.order_items.map((item) => ({ price: item.unit_price, quantity: item.quantity })),
      )
      updates = { discount: true, discount_amount: amount, promo_code: promo.code }
    }

    if (updates.promo_code === previousCode) return

    const { error } = await supabase.from('orders').update(updates).eq('id', id)
    if (!error) {
      setOrders((prev) => prev.map((candidate) => (candidate.id === id ? { ...candidate, ...updates } : candidate)))
      if (previousCode) await adjustPromoUses(previousCode, -1)
      if (updates.promo_code) await adjustPromoUses(updates.promo_code, 1)
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return
    const { data, error } = await supabase
      .from('orders')
      .delete()
      .eq('id', confirmDelete.id)
      .select('id')
    if (!error && data && data.length > 0) {
      setOrders((prev) => prev.filter((order) => order.id !== confirmDelete.id))
    }
    setConfirmDelete(null)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(event) => {
            setSearchQuery(event.target.value)
            setCurrentPage(1)
          }}
          placeholder="Search name, email, phone..."
          className="order-1 w-full min-w-0 rounded-full border border-cookie-charcoal/20 bg-white px-4 py-1.5 text-sm text-cookie-charcoal sm:order-2 sm:w-auto sm:max-w-xs sm:flex-1"
        />
        <button
          type="button"
          onClick={() => setShowNewOrder(true)}
          className="order-2 flex-none rounded-full bg-cookie-rust px-4 py-1.5 text-xs font-bold text-cookie-cream uppercase sm:order-1"
        >
          + New order
        </button>
        <div className="order-3 inline-flex rounded-full bg-cookie-charcoal/10 p-1 sm:ml-auto">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('pending')
              setCurrentPage(1)
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase transition-colors ${
              statusFilter === 'pending' ? 'bg-cookie-rust text-cookie-cream' : 'text-cookie-charcoal/60'
            }`}
          >
            Current
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('completed')
              setCurrentPage(1)
            }}
            className={`rounded-full px-4 py-1.5 text-xs font-bold uppercase transition-colors ${
              statusFilter === 'completed' ? 'bg-cookie-rust text-cookie-cream' : 'text-cookie-charcoal/60'
            }`}
          >
            Completed
          </button>
        </div>
      </div>

      <div className="hidden overflow-x-auto rounded-lg border border-cookie-charcoal/15 bg-white sm:block">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="bg-cookie-brown text-xs font-bold text-cookie-cream uppercase">
              <th className="px-3 py-2">
                <SortableHeader label="Customer" sortKey="customer" activeKey={sortKey} direction={sortDirection} onSort={handleSort} />
              </th>
              <th className="px-3 py-2">
                <SortableHeader label="Pickup" sortKey="pickup" activeKey={sortKey} direction={sortDirection} onSort={handleSort} />
              </th>
              <th className="px-3 py-2">Items</th>
              <th className="px-3 py-2">Notes</th>
              <th className="px-3 py-2">Promo</th>
              <th className="px-3 py-2 text-center">
                <SortableHeader label="Total" sortKey="total" activeKey={sortKey} direction={sortDirection} onSort={handleSort} />
              </th>
              {statusFilter === 'completed' && <th className="px-3 py-2 text-center">Profit</th>}
              {statusFilter === 'completed' && <th className="px-3 py-2 text-center">Packaging</th>}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {pageOrders.map((order, index) => (
              <tr key={order.id} className={index % 2 === 1 ? 'bg-cookie-honey/25' : ''}>
                <td className="px-3 py-2">
                  <p className="font-bold text-cookie-brown">{order.full_name}</p>
                  <p className="text-xs text-cookie-charcoal/50">+389{order.phone}</p>
                  <p className="text-xs text-cookie-charcoal/50">{order.email}</p>
                  <DeliveryInfo order={order} onFeeChange={setOrderDeliveryFee} />
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-cookie-charcoal/70">
                  {formatPickupCell(order.pickup_date, order.pickup_time)}
                </td>
                <td className="px-3 py-2 text-cookie-charcoal/70">
                  {order.order_items.map((item) => (
                    <p key={item.id}>
                      {item.cookie_name} x{item.quantity}
                    </p>
                  ))}
                  {order.order_merch_items.map((item) => (
                    <p key={item.id}>
                      {item.merch_name} x{item.quantity}
                    </p>
                  ))}
                </td>
                <td className="max-w-[200px] px-3 py-2 whitespace-pre-wrap text-cookie-charcoal/70">
                  {order.notes}
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={order.promo_code ?? ''}
                      onChange={(event) => setOrderPromo(order.id, event.target.value)}
                      aria-label="Promo code"
                      className="rounded-lg border border-cookie-charcoal/20 bg-white px-2 py-1 font-mono text-xs"
                    >
                      <option value="">None</option>
                      {order.promo_code && !promoCodes.some((promo) => promo.code === order.promo_code) && (
                        <option value={order.promo_code}>{order.promo_code}</option>
                      )}
                      {promoCodes.map((promo) => (
                        <option key={promo.code} value={promo.code}>
                          {promo.code}
                        </option>
                      ))}
                    </select>
                    {order.discount && (
                      <span className="font-mono text-xs text-cookie-charcoal/50">
                        -{order.discount_amount} den
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2 text-center font-mono font-bold text-cookie-brown">
                  {effectiveTotal(order)} den
                </td>
                {statusFilter === 'completed' && (
                  <td className="px-3 py-2 text-center font-mono font-bold text-cookie-brown">
                    {formatDen(orderProfit(order))} den
                  </td>
                )}
                {statusFilter === 'completed' && (
                  <td className="px-3 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => setPackagingOrderId(order.id)}
                      className="rounded-full border border-cookie-charcoal/20 px-3 py-1 font-mono text-xs font-bold text-cookie-charcoal/70 uppercase"
                    >
                      {formatDen(packagingCost(order))} den
                    </button>
                  </td>
                )}
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <OrderActionButtons
                      order={order}
                      onEdit={setEditingOrder}
                      onMarkCompleted={markCompleted}
                      onDelete={setConfirmDelete}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {sortedOrders.length === 0 && (
          <p className="px-4 py-6 text-sm text-cookie-charcoal/50">
            No {statusFilter === 'pending' ? 'current' : 'completed'} orders{query ? ' match your search' : ''}.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:hidden">
        {pageOrders.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            showPackaging={statusFilter === 'completed'}
            promoCodes={promoCodes}
            onPromoChange={setOrderPromo}
            onEdit={setEditingOrder}
            onMarkCompleted={markCompleted}
            onDelete={setConfirmDelete}
            onOpenPackaging={setPackagingOrderId}
            onDeliveryFeeChange={setOrderDeliveryFee}
          />
        ))}
        {sortedOrders.length === 0 && (
          <p className="rounded-lg border border-cookie-charcoal/15 bg-white px-4 py-6 text-sm text-cookie-charcoal/50">
            No {statusFilter === 'pending' ? 'current' : 'completed'} orders{query ? ' match your search' : ''}.
          </p>
        )}
      </div>

      {sortedOrders.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-cookie-charcoal/50">
            {sortedOrders.length} order{sortedOrders.length === 1 ? '' : 's'} · page {page} of {totalPages}
          </p>
          <div className="inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              disabled={page <= 1}
              className="rounded-full border border-cookie-charcoal/20 px-3 py-1 text-xs font-bold text-cookie-charcoal/70 uppercase disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={page >= totalPages}
              className="rounded-full border border-cookie-charcoal/20 px-3 py-1 text-xs font-bold text-cookie-charcoal/70 uppercase disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {confirmDelete && (
        <ConfirmModal
          message={
            <>
              Delete the order from{' '}
              <span className="font-bold text-cookie-brown">{confirmDelete.full_name}</span>? This
              can&apos;t be undone.
            </>
          }
          onCancel={() => setConfirmDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {packagingOrder && (
        <PackagingModal
          order={packagingOrder}
          packagingItems={packagingItems}
          onAdd={addPackaging}
          onEdit={editPackaging}
          onRemove={removePackaging}
          onClose={() => setPackagingOrderId(null)}
        />
      )}

      {showNewOrder && (
        <OrderFormModal
          mode="create"
          cookieOptions={cookieOptions}
          promoCodes={promoCodes}
          onSubmit={createOrder}
          onClose={() => setShowNewOrder(false)}
        />
      )}

      {editingOrder && (
        <OrderFormModal
          mode="edit"
          cookieOptions={cookieOptions}
          promoCodes={promoCodes}
          initial={{
            fullName: editingOrder.full_name,
            email: editingOrder.email,
            phone: editingOrder.phone,
            pickupDate: editingOrder.pickup_date,
            pickupTime: editingOrder.pickup_time,
            notes: editingOrder.notes ?? '',
            promoCode: editingOrder.promo_code ?? '',
            lines: editingOrder.order_items.map((item) => ({
              slug: item.cookie_slug,
              quantity: String(item.quantity),
            })),
          }}
          merchSubtotal={editingOrder.order_merch_items.reduce(
            (sum, item) => sum + item.quantity * item.unit_price,
            0,
          )}
          onSubmit={(payload) => updateOrder(editingOrder.id, payload)}
          onClose={() => setEditingOrder(null)}
        />
      )}
    </div>
  )
}

export default OrdersTab
