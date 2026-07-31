'use client'

import * as React from 'react'
import { getAccessToken } from '#/features/auth/browser-auth'
import { pricePosCartServerFn } from '#/features/pos/config-server-functions'
import { usePosTenantId } from '#/features/pos/shared/use-pos-query'
import {
  toPriceCartInput,
  usePosCartStore,
} from '#/features/pos/sell/pos-cart-store'
import { priceCartOffline } from '#/features/pos/offline/offline-pricing'
import type {
  OfflineCatalogEntry,
  OfflineTaxRate,
} from '#/features/pos/offline/offline-pricing'
import type { PricedCartResult } from '#/server/pos/price-cart-service'

// Re-prices the cart on the server after every change.
//
// The server is the ONLY pricing authority: promotions, price lists, tax and
// rounding all live there, and a client that computed its own totals would be a
// client that could be edited into giving discounts. The debounce exists so
// holding down "+" does not fire a request per keystroke, and `isStale` lets the
// UI refuse to open the tender screen against a figure that is still settling.

const DEBOUNCE_MS = 350

export interface SellPricingState {
  priced: PricedCartResult | null
  isPricing: boolean
  isStale: boolean
  error: string | null
  // True when the totals were computed on this device because the server was
  // unreachable. They are provisional: the server re-prices on replay.
  isProvisional: boolean
  provisionalCaveats: Array<string>
  refresh: () => void
}

export interface OfflinePricingFallback {
  enabled: boolean
  products: ReadonlyArray<OfflineCatalogEntry>
  taxRates: ReadonlyArray<OfflineTaxRate>
  pricesIncludeTax: boolean
}

export function useSellPricing(
  offlineFallback?: OfflinePricingFallback,
): SellPricingState {
  const tenantId = usePosTenantId()
  const registerId = usePosCartStore((state) => state.registerId)
  const warehouseId = usePosCartStore((state) => state.warehouseId)
  const customer = usePosCartStore((state) => state.customer)
  const orderType = usePosCartStore((state) => state.orderType)
  const lines = usePosCartStore((state) => state.lines)
  const charges = usePosCartStore((state) => state.charges)
  const couponCode = usePosCartStore((state) => state.couponCode)
  const saleDiscount = usePosCartStore((state) => state.saleDiscount)
  const hydrated = usePosCartStore((state) => state.hydrated)

  const [priced, setPriced] = React.useState<PricedCartResult | null>(null)
  const [isPricing, setIsPricing] = React.useState(false)
  const [isStale, setIsStale] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [isProvisional, setIsProvisional] = React.useState(false)
  const [provisionalCaveats, setProvisionalCaveats] = React.useState<
    Array<string>
  >([])
  const [nonce, setNonce] = React.useState(0)

  const input = React.useMemo(
    () =>
      toPriceCartInput({
        registerId,
        warehouseId,
        customer,
        orderType,
        lines,
        charges,
        couponCode,
        saleDiscount,
      }),
    [
      registerId,
      warehouseId,
      customer,
      orderType,
      lines,
      charges,
      couponCode,
      saleDiscount,
    ],
  )

  // Serialised so the effect compares by value; the objects above are rebuilt on
  // every store update even when nothing meaningful changed.
  const inputKey = JSON.stringify(input)

  React.useEffect(() => {
    if (!tenantId || !hydrated) {
      return
    }

    if (input.lines.length === 0) {
      setPriced(null)
      setIsStale(false)
      setError(null)
      setIsProvisional(false)
      setProvisionalCaveats([])
      return
    }

    setIsStale(true)
    // Guards against a slow earlier response overwriting a newer one — at a till
    // that would show the previous customer's total.
    let cancelled = false

    const handle = window.setTimeout(async () => {
      setIsPricing(true)
      try {
        const accessToken = await getAccessToken()
        if (!accessToken) {
          throw new Error('Your session has expired. Sign in again.')
        }
        const result = await pricePosCartServerFn({
          data: { accessToken, tenantId, input },
        })
        if (!cancelled) {
          setPriced(result as PricedCartResult)
          setError(null)
          setIsStale(false)
          setIsProvisional(false)
          setProvisionalCaveats([])
        }
      } catch (cause) {
        if (cancelled) {
          return
        }

        // With the server unreachable, price the cart on this device so the
        // cashier can still finish the transaction. The result is explicitly
        // provisional — `completeCheckout` re-prices it on replay and records
        // any difference as a variance.
        if (offlineFallback?.enabled) {
          const local = priceCartOffline({
            lines,
            products: offlineFallback.products,
            taxRates: offlineFallback.taxRates,
            pricesIncludeTax: offlineFallback.pricesIncludeTax,
            couponCode,
            saleDiscount,
          })

          setPriced({
            totals: {
              subtotal: local.subtotal,
              discountTotal: local.discountTotal,
              taxTotal: local.taxTotal,
              serviceChargeTotal: '0.00',
              deliveryFee: '0.00',
              tipTotal: '0.00',
              roundingTotal: '0.00',
              grandTotal: local.grandTotal,
            },
            lines: local.lines,
            lineMeta: [],
            discounts: [],
            charges: [],
            taxSummary: [],
            currencyCode: 'EGP',
          } as unknown as PricedCartResult)

          setIsProvisional(true)
          setProvisionalCaveats(local.caveats)
          setIsStale(false)
          setError(null)
          return
        }

        setError(
          cause instanceof Error ? cause.message : 'Could not price this cart.',
        )
      } finally {
        if (!cancelled) {
          setIsPricing(false)
        }
      }
    }, DEBOUNCE_MS)

    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, hydrated, inputKey, nonce])

  const refresh = React.useCallback(() => setNonce((value) => value + 1), [])

  return {
    priced,
    isPricing,
    isStale,
    error,
    isProvisional,
    provisionalCaveats,
    refresh,
  }
}
