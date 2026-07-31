'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// The cart a cashier is ringing up.
//
// Persisted to localStorage on purpose. A till is a machine that gets kicked,
// unplugged and reloaded mid-transaction, and losing a half-rung basket in front
// of a queue is the failure everyone remembers. Persistence also gives the
// offline queue (spec 009) something to serialise.
//
// This store holds INTENT only — quantities, overrides, which customer. It never
// holds computed money: totals come from the server's `priceCart`, so the price
// on screen is always a price the server is willing to honour.

export interface CartLineOverride {
  // Pending approval captured at the counter; sent with the checkout so the
  // server records who authorised the exception.
  approverProfileId: string
  reasonCodeId?: string | null
  note?: string | null
}

export interface CartLine {
  lineId: string
  productId: string
  variantId: string | null
  uomId: string | null
  name: string
  sku: string | null
  quantity: string
  // Set only when the cashier keyed a different price; otherwise the server
  // resolves it through the price list.
  unitPriceOverride: string | null
  manualDiscount: string | null
  isTaxExempt: boolean
  notes: string | null
  scannedBarcode: string | null
  priceOverride?: CartLineOverride | null
  discountOverride?: CartLineOverride | null
}

// Mirrors `posChargeKindSchema` — the server rejects anything else.
export type CartChargeKind =
  | 'SERVICE_CHARGE'
  | 'DELIVERY_FEE'
  | 'PACKAGING'
  | 'TIP'
  | 'ROUNDING'
  | 'OTHER'

export interface CartCharge {
  kind: CartChargeKind
  label: string
  amount: string
  isTaxable?: boolean
}

export interface CartCustomer {
  id: string
  name: string
  phone?: string | null
  priceListId?: string | null
  isTaxExempt?: boolean
}

export type CartMode = 'SALE' | 'RETURN'

interface CartState {
  // Minted once per cart, NOT at submit: a crash between "the customer paid" and
  // "the request was sent" must dedupe on retry.
  idempotencyKey: string
  mode: CartMode
  registerId: string | null
  posSessionId: string | null
  warehouseId: string | null
  customer: CartCustomer | null
  orderType: 'COUNTER' | 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'
  lines: Array<CartLine>
  charges: Array<CartCharge>
  couponCode: string | null
  saleDiscount: { amount: string; reasonCodeId?: string | null } | null
  notes: string | null
  // Identifies the browser tab that owns this cart, so a second kiosk tab can
  // warn instead of silently fighting over the same localStorage key.
  ownerTabId: string | null
  hydrated: boolean

  setSession: (input: {
    registerId: string | null
    posSessionId: string | null
    warehouseId: string | null
  }) => void
  setMode: (mode: CartMode) => void
  setCustomer: (customer: CartCustomer | null) => void
  setOrderType: (orderType: CartState['orderType']) => void
  addLine: (line: Omit<CartLine, 'lineId'> & { lineId?: string }) => void
  updateLine: (lineId: string, patch: Partial<CartLine>) => void
  setQuantity: (lineId: string, quantity: string) => void
  incrementQuantity: (lineId: string, step?: number) => void
  removeLine: (lineId: string) => void
  setCharge: (charge: CartCharge) => void
  removeCharge: (kind: CartCharge['kind']) => void
  setCoupon: (code: string | null) => void
  setSaleDiscount: (
    discount: { amount: string; reasonCodeId?: string | null } | null,
  ) => void
  setNotes: (notes: string | null) => void
  loadLines: (lines: Array<CartLine>) => void
  clear: () => void
  claimTab: (tabId: string) => void
}

function newKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  // Only reached in very old browsers; the server treats a missing key as
  // "not idempotent" rather than failing the sale.
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

const EMPTY = {
  mode: 'SALE' as CartMode,
  customer: null,
  orderType: 'COUNTER' as const,
  lines: [] as Array<CartLine>,
  charges: [] as Array<CartCharge>,
  couponCode: null,
  saleDiscount: null,
  notes: null,
}

export const usePosCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      idempotencyKey: newKey(),
      registerId: null,
      posSessionId: null,
      warehouseId: null,
      ownerTabId: null,
      hydrated: false,
      ...EMPTY,

      setSession: (input) => set(input),
      setMode: (mode) => set({ mode }),
      setCustomer: (customer) => set({ customer }),
      setOrderType: (orderType) => set({ orderType }),

      addLine: (line) => {
        const lines = get().lines
        // Scanning the same barcode twice bumps the quantity rather than adding
        // a second row — anything else makes a 20-item basket unreadable. Lines
        // carrying an override stay separate, because their price differs.
        const mergeable = lines.find(
          (existing) =>
            existing.productId === line.productId &&
            existing.variantId === (line.variantId ?? null) &&
            existing.unitPriceOverride === null &&
            line.unitPriceOverride == null &&
            existing.manualDiscount === null,
        )

        if (mergeable) {
          set({
            lines: lines.map((existing) =>
              existing.lineId === mergeable.lineId
                ? {
                    ...existing,
                    quantity: String(
                      Number(existing.quantity) + Number(line.quantity || '1'),
                    ),
                  }
                : existing,
            ),
          })
          return
        }

        set({
          lines: [
            ...lines,
            {
              ...line,
              lineId: line.lineId ?? newKey(),
              // Defaults applied after the spread so an explicitly-passed null
              // still wins over them.
              variantId: line.variantId ?? null,
              uomId: line.uomId ?? null,
              unitPriceOverride: line.unitPriceOverride ?? null,
              manualDiscount: line.manualDiscount ?? null,
              isTaxExempt: line.isTaxExempt ?? false,
              notes: line.notes ?? null,
              scannedBarcode: line.scannedBarcode ?? null,
            },
          ],
        })
      },

      updateLine: (lineId, patch) =>
        set({
          lines: get().lines.map((line) =>
            line.lineId === lineId ? { ...line, ...patch } : line,
          ),
        }),

      setQuantity: (lineId, quantity) =>
        set({
          lines: get().lines.map((line) =>
            line.lineId === lineId ? { ...line, quantity } : line,
          ),
        }),

      incrementQuantity: (lineId, step = 1) =>
        set({
          lines: get().lines.flatMap((line) => {
            if (line.lineId !== lineId) {
              return [line]
            }
            const next = Number(line.quantity) + step
            // Decrementing to zero removes the line, which is what a cashier
            // tapping "−" repeatedly expects.
            return next <= 0 ? [] : [{ ...line, quantity: String(next) }]
          }),
        }),

      removeLine: (lineId) =>
        set({ lines: get().lines.filter((line) => line.lineId !== lineId) }),

      setCharge: (charge) => {
        const others = get().charges.filter(
          (entry) => entry.kind !== charge.kind,
        )
        set({
          charges: Number(charge.amount) > 0 ? [...others, charge] : others,
        })
      },

      removeCharge: (kind) =>
        set({ charges: get().charges.filter((entry) => entry.kind !== kind) }),

      setCoupon: (couponCode) => set({ couponCode }),
      setSaleDiscount: (saleDiscount) => set({ saleDiscount }),
      setNotes: (notes) => set({ notes }),
      loadLines: (lines) => set({ lines }),

      // A new key per cart, so the next sale is a different transaction as far
      // as the server's idempotency check is concerned.
      clear: () => set({ ...EMPTY, idempotencyKey: newKey() }),

      claimTab: (tabId) => set({ ownerTabId: tabId }),
    }),
    {
      name: 'pos.cart.v1',
      partialize: (state) => ({
        idempotencyKey: state.idempotencyKey,
        mode: state.mode,
        registerId: state.registerId,
        posSessionId: state.posSessionId,
        warehouseId: state.warehouseId,
        customer: state.customer,
        orderType: state.orderType,
        lines: state.lines,
        charges: state.charges,
        couponCode: state.couponCode,
        saleDiscount: state.saleDiscount,
        notes: state.notes,
        ownerTabId: state.ownerTabId,
      }),
      // Nothing may read the cart until localStorage has been replayed —
      // rendering an empty basket for a frame and then filling it is how a
      // cashier ends up ringing an item twice.
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.hydrated = true
        }
      },
    },
  ),
)

// Selector helpers kept out of components so the cart's shape can change without
// touching every screen.
export function cartLineCount(lines: ReadonlyArray<CartLine>): number {
  return lines.reduce((total, line) => total + Number(line.quantity || 0), 0)
}

export function cartIsEmpty(lines: ReadonlyArray<CartLine>): boolean {
  return lines.length === 0
}

// The payload shape `pricePosCartServerFn` and `completePosCheckoutServerFn`
// both expect. Built here so the two calls can never drift apart.
export function toPriceCartInput(state: {
  registerId: string | null
  warehouseId: string | null
  customer: CartCustomer | null
  orderType: CartState['orderType']
  lines: ReadonlyArray<CartLine>
  charges: ReadonlyArray<CartCharge>
  couponCode: string | null
  saleDiscount: { amount: string; reasonCodeId?: string | null } | null
}) {
  return {
    registerId: state.registerId,
    warehouseId: state.warehouseId,
    customerId: state.customer?.id ?? null,
    orderType: state.orderType,
    couponCode: state.couponCode,
    lines: state.lines.map((line) => ({
      lineId: line.lineId,
      productId: line.productId,
      variantId: line.variantId,
      uomId: line.uomId,
      quantity: line.quantity,
      unitPriceOverride: line.unitPriceOverride,
      manualDiscount: line.manualDiscount,
      isTaxExempt: line.isTaxExempt,
      notes: line.notes,
      scannedBarcode: line.scannedBarcode,
    })),
    charges: state.charges.map((charge) => ({
      kind: charge.kind,
      label: charge.label,
      amount: charge.amount,
      isTaxable: charge.isTaxable ?? false,
    })),
    saleDiscounts: state.saleDiscount
      ? [
          {
            label: 'Order discount',
            amount: state.saleDiscount.amount,
            reasonCodeId: state.saleDiscount.reasonCodeId ?? null,
          },
        ]
      : [],
  }
}
