'use client'

import * as React from 'react'
import { getAccessToken } from '#/features/auth/browser-auth'
import { AccessGuard } from '#/features/auth/access-guard'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  completePosCheckoutServerFn,
  parkPosSaleServerFn,
} from '#/features/pos/config-server-functions'
import { usePosTenantId } from '#/features/pos/shared/use-pos-query'
import { usePosRealtime } from '#/features/pos/shared/use-pos-realtime'
import {
  errorMessage,
  formatMoney,
  formatQty,
} from '#/features/pos/shared/format'
import {
  usePosCartStore,
  toPriceCartInput,
} from '#/features/pos/sell/pos-cart-store'
import { useSellPricing } from '#/features/pos/sell/use-sell-pricing'
import {
  resolveBarcode,
  useOpenPosSessions,
  usePosAvailability,
  usePosCatalog,
  usePosPaymentMethods,
  usePosRegisters,
} from '#/features/pos/sell/use-sell-data'
import { TenderDialog } from '#/features/pos/sell/tender-dialog'
import { CustomerPanel } from '#/features/pos/sell/customer-panel'
import { PinOverrideDialog } from '#/features/pos/sell/pin-override-dialog'
import { printReceipt } from '#/features/pos/sell/receipt-print'
import { SessionGate } from '#/features/pos/sell/session-gate'
import {
  usePosDeviceId,
  useOfflineSync,
} from '#/features/pos/offline/use-offline-sync'
import { useEffectivePosSettings } from '#/features/pos/sell/use-sell-data'
import { useCatalogCache } from '#/features/pos/offline/use-catalog-cache'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import type { TenderRow } from '#/features/pos/sell/tender-dialog'

// The till.
//
// Laid out as three columns because that is the shape of the job: what you can
// sell (left), what the customer is buying (centre/right), and what they owe.
// Everything is sized for a finger rather than a mouse — the grid tiles and the
// quantity controls are all >= 44px, and the pay button is the largest target on
// the screen.

// Distinguishes "the server never heard us" from "the server said no".
//
// Only the first is safe to queue: a sale the server rejected for insufficient
// stock or a declined tender has been answered, and queueing it would replay a
// decision that was already made. A fetch that never completed throws a
// TypeError in every browser; an HTTP error carries a status.
function isNetworkFailure(cause: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true
  }
  if (cause instanceof TypeError) {
    return true
  }
  if (cause instanceof Error) {
    const message = cause.message.toLowerCase()
    return (
      message.includes('failed to fetch') ||
      message.includes('networkerror') ||
      message.includes('network request failed') ||
      message.includes('load failed')
    )
  }
  return false
}

interface CatalogProduct {
  id: string
  sku: string
  name: string
  categoryId: string | null
  baseUomId: string
  salesUomId: string | null
  defaultPrice: string | null
  taxRateId: string | null
  barcodes: Array<string>
  isOpenPrice: boolean
  imageUrl: string | null
}

export function SellWorkspace() {
  const { permissions, roles, isLoading } = usePermissions()

  if (isLoading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="text-sm text-muted-foreground">Loading till…</p>
      </div>
    )
  }

  return (
    <AccessGuard
      permissions={['pos.sell', 'pos.access']}
      userPermissions={permissions}
      userRoles={roles}
      fallback={
        <div className="grid min-h-dvh place-items-center p-8 text-center">
          <div>
            <h1 className="ops-title text-xl">No till access</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Your account is not allowed to ring up sales.
            </p>
          </div>
        </div>
      }
    >
      <SellScreen />
    </AccessGuard>
  )
}

function SellScreen() {
  const tenantId = usePosTenantId()
  usePosRealtime(['sales', 'sessions'])

  const cart = usePosCartStore()
  const registers = usePosRegisters()
  const sessions = useOpenPosSessions()
  const paymentMethods = usePosPaymentMethods()
  const settings = useEffectivePosSettings(cart.registerId)
  const deviceId = usePosDeviceId()

  const offlineEnabled = settings.data?.offlineEnabled ?? false
  const offline = useOfflineSync({
    deviceId,
    registerId: cart.registerId,
    maxQueueHours: settings.data?.offlineMaxQueueHours ?? 24,
    enabled: offlineEnabled,
  })

  const [search, setSearch] = React.useState('')
  const [categoryId, setCategoryId] = React.useState<string | null>(null)
  const [tenderOpen, setTenderOpen] = React.useState(false)
  const [customerOpen, setCustomerOpen] = React.useState(false)
  const [couponDraft, setCouponDraft] = React.useState('')
  const [banner, setBanner] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [override, setOverride] = React.useState<{
    lineId: string
    newPrice: string
  } | null>(null)

  const catalog = usePosCatalog({
    warehouseId: cart.warehouseId,
    registerId: cart.registerId,
    search,
    categoryId,
  })

  const searchRef = React.useRef<HTMLInputElement | null>(null)

  // Falls back to the last catalogue this device saw if the live read fails, so
  // a network drop does not leave the cashier staring at an empty grid.
  const catalogCache = useCatalogCache({
    live: catalog.data,
    isError: catalog.isError,
    version: catalog.data?.version,
    warehouseId: cart.warehouseId,
    enabled: offlineEnabled,
  })

  const catalogData = catalogCache.data
  const products = (catalogData?.products ?? []) as Array<CatalogProduct>
  const currencyCode = catalogData?.currencyCode ?? 'EGP'

  // Server pricing is authoritative; this only takes over when it is
  // unreachable, so a cashier is never blocked mid-transaction by an outage.
  const pricing = useSellPricing({
    enabled: offlineEnabled,
    products: products.map((product) => ({
      id: product.id,
      defaultPrice: product.defaultPrice,
      taxRateId: product.taxRateId,
    })),
    taxRates: catalogData?.taxRates ?? [],
    pricesIncludeTax: settings.data?.pricesIncludeTax ?? false,
  })

  const availability = usePosAvailability(
    cart.warehouseId,
    products.slice(0, 200).map((product) => product.id),
  )

  // Keyboard-wedge scanners type fast and finish with Enter. Listening at the
  // document level means a scan works wherever the cashier last tapped, which is
  // how the hardware is actually used.
  React.useEffect(() => {
    let buffer = ''
    let lastAt = 0

    function onKeyDown(event: KeyboardEvent) {
      const now = Date.now()
      if (now - lastAt > 80) {
        buffer = ''
      }
      lastAt = now

      if (event.key === 'Enter' && buffer.length >= 4) {
        const scanned = buffer
        buffer = ''
        void handleScan(scanned)
        return
      }
      if (event.key.length === 1) {
        buffer += event.key
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, products])

  // Shortcuts a cashier can learn: F2 pay, F4 park, / focus search.
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'F2') {
        event.preventDefault()
        openTender()
      } else if (event.key === 'F4') {
        event.preventDefault()
        void handlePark()
      } else if (
        event.key === '/' &&
        document.activeElement !== searchRef.current
      ) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })

  async function handleScan(barcode: string) {
    if (!tenantId) {
      return
    }
    const local = products.find((product) => product.barcodes.includes(barcode))
    if (local) {
      addProduct(local)
      return
    }
    try {
      const resolved = await resolveBarcode(tenantId, barcode)
      if (!resolved) {
        setBanner(`No product matches barcode ${barcode}.`)
        return
      }
      const product = products.find((entry) => entry.id === resolved.productId)
      if (product) {
        addProduct(product, barcode)
      } else {
        setBanner('That product is not available at this store.')
      }
    } catch (cause) {
      setBanner(errorMessage(cause))
    }
  }

  function addProduct(product: CatalogProduct, scannedBarcode?: string) {
    cart.addLine({
      productId: product.id,
      variantId: null,
      uomId: product.salesUomId ?? product.baseUomId,
      name: product.name,
      sku: product.sku,
      quantity: '1',
      unitPriceOverride: null,
      manualDiscount: null,
      isTaxExempt: false,
      notes: null,
      scannedBarcode: scannedBarcode ?? null,
    })
    setBanner(null)
  }

  function openTender() {
    if (cart.lines.length === 0) {
      setBanner('The basket is empty.')
      return
    }
    if (!cart.posSessionId) {
      setBanner('Open a shift before taking payment.')
      return
    }
    // Refuse to take money against a figure that is still settling — the
    // customer must never be charged a total that is mid-calculation. A
    // provisional (offline) total IS allowed through: it is the best figure
    // available during an outage, and the alternative is turning the customer
    // away.
    if (pricing.isStale || pricing.isPricing || !pricing.priced) {
      setBanner('Still pricing — try again in a moment.')
      return
    }
    setTenderOpen(true)
  }

  async function handleCheckout(tenders: Array<TenderRow>) {
    if (!tenantId || !pricing.priced) {
      return
    }
    setBusy(true)

    const checkoutInput = {
      ...toPriceCartInput(cart),
      idempotencyKey: cart.idempotencyKey,
      posSessionId: cart.posSessionId,
      tenders: tenders.map((row) => ({
        methodCode: row.methodCode,
        amount: String(Number(row.amount).toFixed(2)),
        reference: row.reference || null,
      })),
    }

    try {
      const accessToken = await getAccessToken()
      if (!accessToken) {
        throw new Error('Your session has expired. Sign in again.')
      }

      const result = await completePosCheckoutServerFn({
        data: { accessToken, tenantId, input: checkoutInput },
      })

      setTenderOpen(false)
      const saleId = (result as { sale?: { id?: string } }).sale?.id
      cart.clear()

      if (saleId) {
        try {
          await printReceipt({ tenantId, saleId })
        } catch (printError) {
          // The sale is committed; a printing problem is not a sale problem.
          setBanner(errorMessage(printError))
        }
      }
    } catch (cause) {
      // The customer has handed over money. If the server is simply unreachable
      // we keep the sale rather than losing it — it carries the idempotency key
      // minted with this cart, so replaying it later produces one sale, not two.
      // A rejection the SERVER issued (insufficient stock, a bad tender) is a
      // real answer and must surface to the cashier instead of being queued.
      if (offlineEnabled && isNetworkFailure(cause)) {
        try {
          await offline.queueSale({
            idempotencyKey: cart.idempotencyKey,
            payload: checkoutInput,
          })
          setTenderOpen(false)
          cart.clear()
          setBanner(
            'No connection — the sale is saved on this device and will sync automatically. Hand the customer a written receipt.',
          )
          return
        } catch {
          throw new Error(
            'No connection, and this device cannot store the sale. Do not let the customer leave without a receipt.',
          )
        }
      }

      throw new Error(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function handlePark() {
    if (!tenantId || cart.lines.length === 0) {
      return
    }
    try {
      const accessToken = await getAccessToken()
      if (!accessToken) {
        return
      }
      await parkPosSaleServerFn({
        data: {
          accessToken,
          tenantId,
          input: {
            ...toPriceCartInput(cart),
            idempotencyKey: cart.idempotencyKey,
            posSessionId: cart.posSessionId,
            parkedName: cart.customer?.name ?? null,
          },
        },
      })
      cart.clear()
      setBanner('Basket parked.')
    } catch (cause) {
      setBanner(errorMessage(cause))
    }
  }

  const totals = pricing.priced?.totals
  const lineMetaById = new Map(
    (pricing.priced?.lineMeta ?? []).map((meta) => [meta.lineId, meta]),
  )
  const pricedLineById = new Map(
    (pricing.priced?.lines ?? []).map((line) => [line.lineId, line]),
  )

  if (!cart.hydrated) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="text-sm text-muted-foreground">Loading till…</p>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background">
      <SessionGate
        registers={registers.data ?? []}
        sessions={sessions.data ?? []}
        registerId={cart.registerId}
        posSessionId={cart.posSessionId}
        onReady={(input) => cart.setSession(input)}
      />

      <header className="ops-topbar flex items-center gap-4 border-b border-border px-5 py-3">
        <div className="flex-1">
          <p className="ops-kicker">Point of sale</p>
          <h1 className="ops-title text-lg">
            {registers.data?.find((register) => register.id === cart.registerId)
              ?.name ?? 'Select a register'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {offlineEnabled && offline.queuedCount > 0 && (
            <button
              type="button"
              onClick={() => void offline.syncNow()}
              className="rounded-full border border-amber-400/60 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300"
              title="Sales saved on this device, waiting to reach the server"
            >
              {offline.isSyncing
                ? 'Syncing…'
                : `${offline.queuedCount} queued — sync now`}
            </button>
          )}
          {offlineEnabled && !offline.isOnline && offline.queuedCount === 0 && (
            <span className="rounded-full border border-border bg-muted px-3 py-1.5 text-xs">
              Offline
            </span>
          )}
          <Button variant="outline" onClick={() => setCustomerOpen(true)}>
            {cart.customer ? cart.customer.name : 'Add customer'}
          </Button>
          <Button variant="outline" onClick={() => void handlePark()}>
            Park (F4)
          </Button>
        </div>
      </header>

      {banner && (
        <div className="border-b border-border bg-muted/60 px-5 py-2 text-sm">
          {banner}
        </div>
      )}

      {catalogCache.isStale && (
        <div className="border-b border-amber-400/50 bg-amber-500/10 px-5 py-2 text-sm text-amber-800 dark:text-amber-300">
          Showing the catalogue saved on this device
          {catalogCache.cachedAt
            ? ` (${new Date(catalogCache.cachedAt).toLocaleString()})`
            : ''}
          . Prices may have changed since.
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[1.6fr_1fr]">
        {/* Products */}
        <section className="flex flex-col overflow-hidden border-e border-border">
          <div className="flex items-center gap-2 p-4">
            <Input
              ref={searchRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search or scan (press / to focus)"
              className="h-12 text-base"
            />
          </div>

          <div className="flex flex-wrap gap-2 px-4 pb-3">
            <Button
              size="sm"
              variant={categoryId === null ? 'default' : 'outline'}
              onClick={() => setCategoryId(null)}
            >
              All
            </Button>
            {(catalogData?.categories ?? []).slice(0, 12).map((category) => (
              <Button
                key={category.id}
                size="sm"
                variant={categoryId === category.id ? 'default' : 'outline'}
                onClick={() => setCategoryId(category.id)}
              >
                {category.name}
              </Button>
            ))}
          </div>

          <div className="grid flex-1 grid-cols-2 content-start gap-3 overflow-y-auto p-4 sm:grid-cols-3 xl:grid-cols-4">
            {catalog.isLoading && (
              <p className="col-span-full text-sm text-muted-foreground">
                Loading catalog…
              </p>
            )}
            {!catalog.isLoading && products.length === 0 && (
              <p className="col-span-full text-sm text-muted-foreground">
                Nothing matches “{search}”.
              </p>
            )}
            {products.map((product) => {
              const stock = availability.data?.[product.id]
              const out = stock ? Number(stock.available) <= 0 : false
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addProduct(product)}
                  className="pin-card flex min-h-28 flex-col justify-between p-3 text-start"
                >
                  <span className="line-clamp-2 text-sm font-medium">
                    {product.name}
                  </span>
                  <span className="mt-2 flex items-center justify-between text-xs">
                    <span className="font-semibold">
                      {product.isOpenPrice
                        ? 'Open price'
                        : formatMoney(product.defaultPrice ?? 0, currencyCode)}
                    </span>
                    {stock && (
                      <span
                        className={
                          out ? 'text-destructive' : 'text-muted-foreground'
                        }
                      >
                        {out ? 'Out' : formatQty(stock.available)}
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        {/* Basket */}
        <section className="flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4">
            {cart.lines.length === 0 ? (
              <p className="py-16 text-center text-sm text-muted-foreground">
                Scan or tap a product to start.
              </p>
            ) : (
              <ul className="space-y-2">
                {cart.lines.map((line) => {
                  const priced = pricedLineById.get(line.lineId)
                  const meta = lineMetaById.get(line.lineId)
                  return (
                    <li
                      key={line.lineId}
                      className="rounded-xl border border-border p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {meta?.name ?? line.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatMoney(
                              priced?.unitPrice ?? line.unitPriceOverride ?? 0,
                              currencyCode,
                            )}
                            {line.unitPriceOverride ? ' (overridden)' : ''}
                          </p>
                        </div>
                        <p className="text-sm font-semibold">
                          {formatMoney(priced?.lineTotal ?? 0, currencyCode)}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center gap-2">
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-11 w-11 text-lg"
                          onClick={() =>
                            cart.incrementQuantity(line.lineId, -1)
                          }
                          aria-label="Decrease quantity"
                        >
                          −
                        </Button>
                        <span className="w-12 text-center text-base font-medium">
                          {formatQty(line.quantity)}
                        </span>
                        <Button
                          size="icon"
                          variant="outline"
                          className="h-11 w-11 text-lg"
                          onClick={() => cart.incrementQuantity(line.lineId, 1)}
                          aria-label="Increase quantity"
                        >
                          +
                        </Button>

                        <Button
                          size="sm"
                          variant="ghost"
                          className="ms-auto"
                          onClick={() =>
                            setOverride({ lineId: line.lineId, newPrice: '' })
                          }
                        >
                          Price
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => cart.removeLine(line.lineId)}
                        >
                          Remove
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <footer className="border-t border-border p-4">
            <div className="mb-3 flex items-center gap-2">
              <Input
                value={couponDraft}
                onChange={(event) => setCouponDraft(event.target.value)}
                placeholder="Promo or coupon code"
                className="h-10"
              />
              {cart.couponCode ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    cart.setCoupon(null)
                    setCouponDraft('')
                  }}
                >
                  Remove
                </Button>
              ) : (
                <Button
                  variant="outline"
                  disabled={couponDraft.trim().length === 0}
                  // The code is only a hint — the server decides whether it is
                  // valid, in date and applicable to this basket.
                  onClick={() => cart.setCoupon(couponDraft.trim())}
                >
                  Apply
                </Button>
              )}
            </div>

            <dl className="space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd>{formatMoney(totals?.subtotal ?? 0, currencyCode)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Discount</dt>
                <dd>
                  −{formatMoney(totals?.discountTotal ?? 0, currencyCode)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Tax</dt>
                <dd>{formatMoney(totals?.taxTotal ?? 0, currencyCode)}</dd>
              </div>
              <div className="ops-rule my-2" />
              <div className="flex justify-between text-lg font-semibold">
                <dt>Total</dt>
                <dd>{formatMoney(totals?.grandTotal ?? 0, currencyCode)}</dd>
              </div>
            </dl>

            {pricing.error && (
              <p className="mt-2 text-sm text-destructive">{pricing.error}</p>
            )}

            {pricing.isProvisional && (
              <div className="mt-2 rounded-lg border border-amber-400/50 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <p className="font-medium">
                  Priced on this device — promotions and customer pricing are
                  not applied.
                </p>
                {pricing.provisionalCaveats.map((caveat) => (
                  <p key={caveat}>{caveat}</p>
                ))}
              </div>
            )}

            <Button
              className="mt-4 h-16 w-full text-lg"
              onClick={openTender}
              disabled={cart.lines.length === 0 || pricing.isPricing}
            >
              {pricing.isPricing || pricing.isStale
                ? 'Pricing…'
                : `Pay ${formatMoney(totals?.grandTotal ?? 0, currencyCode)} (F2)`}
            </Button>
          </footer>
        </section>
      </div>

      <TenderDialog
        open={tenderOpen}
        dueAmount={totals?.grandTotal ?? '0'}
        currencyCode={currencyCode}
        methods={(paymentMethods.data ?? []) as never}
        busy={busy}
        onCancel={() => setTenderOpen(false)}
        onConfirm={handleCheckout}
      />

      <CustomerPanel
        open={customerOpen}
        currencyCode={currencyCode}
        onClose={() => setCustomerOpen(false)}
        onSelect={(customer) => cart.setCustomer(customer)}
      />

      <PinOverrideDialog
        open={override !== null}
        kind="PRICE"
        title="Price override"
        description="A supervisor must authorise selling at a different price."
        newValue={override?.newPrice ?? null}
        onCancel={() => setOverride(null)}
        onApproved={(result) => {
          if (override) {
            cart.updateLine(override.lineId, {
              unitPriceOverride: override.newPrice || null,
              priceOverride: { approverProfileId: result.approverProfileId },
            })
          }
          setOverride(null)
        }}
      />
    </div>
  )
}
