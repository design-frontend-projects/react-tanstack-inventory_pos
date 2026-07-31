import { prisma } from '#/server/db/client'
import { ValidationError } from '#/server/auth/errors'
import { dec } from '#/lib/money/decimal'
import { computeCartTotals } from '#/server/pos/engine/cart-totals'
import {
  explodeBundle,
  flattenExplosion,
} from '#/server/pos/engine/bundle-explosion'
import { resolveRetailPrice } from '#/server/pricing/price-resolver'
import { getEffectiveSettings } from '#/server/pos/config-service'
import type {
  CartPricingContext,
  PosCartCharge,
  PosCartLine,
  PosSaleDiscountInput,
  PricedCart,
} from '#/server/pos/engine/cart-totals'
import type { RetailPriceRule } from '#/server/pricing/price-resolver'
import type { TaxComponent } from '#/server/pricing/tax-engine'
import type { PromotionRule } from '#/server/pricing/promotion-engine'
import type {
  PosChargeKind,
  PosOrderType,
} from '#/server/db/generated/prisma/client'
import type { PrismaClientLike } from '#/server/db/types'
import type { CurrentUserContext } from '#/types/auth'

// Server-side cart pricing. This module performs ZERO writes — that is what lets
// `completeCheckout` call it as an anti-tamper gate: the server re-prices the
// cart from the catalog and compares against what the client sent, so a
// hand-edited request cannot buy a television for one pound.
//
// The same `computeCartTotals` engine runs in the browser for the offline cart,
// so an offline sale and an online sale of the same basket agree to the cent.

export interface PriceCartLineInput {
  lineId: string
  productId: string
  variantId?: string | null
  uomId?: string | null
  quantity: string
  // Set only when the cashier overrode the price; otherwise resolved here.
  unitPriceOverride?: string | null
  manualDiscount?: string | null
  isTaxExempt?: boolean
  notes?: string | null
  scannedBarcode?: string | null
}

export interface PriceCartInput {
  registerId?: string | null
  warehouseId?: string | null
  customerId?: string | null
  orderType?: PosOrderType
  channel?: string
  couponCode?: string | null
  lines: ReadonlyArray<PriceCartLineInput>
  charges?: ReadonlyArray<{
    kind: PosChargeKind
    label: string
    amount: string
    isTaxable?: boolean
  }>
  saleDiscounts?: ReadonlyArray<PosSaleDiscountInput>
  at?: string | null
}

export interface PricedCartResult extends PricedCart {
  currencyCode: string
  warehouseId: string | null
  priceListId: string | null
  couponId: string | null
  couponError: string | null
  // Per-line catalog metadata the sell screen needs to render the basket.
  lineMeta: Array<{
    lineId: string
    productId: string
    name: string
    sku: string | null
    trackingPolicy: string
    isStockTracked: boolean
    requiresLotOrSerial: boolean
    productType: string
  }>
}

interface CatalogBundle {
  products: Map<
    string,
    {
      id: string
      sku: string
      name: string
      productType: string
      trackingPolicy: string
      isStockTracked: boolean
      categoryId: string | null
      baseUomId: string
      salesUomId: string | null
      defaultPrice: unknown
      standardCost: unknown
      taxRateId: string | null
    }
  >
  taxComponents: Map<string, Array<TaxComponent>>
  priceRules: Array<RetailPriceRule>
  bundles: Map<
    string,
    {
      componentType: 'KIT_STATIC' | 'BUNDLE_PRICED'
      components: Array<{
        componentProductId: string
        variantId: string | null
        quantity: string
        uomId: string
        isOptional: boolean
        listPrice: string | null
      }>
    }
  >
}

async function loadCatalog(
  tenantId: string,
  productIds: ReadonlyArray<string>,
  priceListIds: ReadonlyArray<string>,
  client: PrismaClientLike,
): Promise<CatalogBundle> {
  const ids = Array.from(new Set(productIds))
  if (ids.length === 0) {
    return {
      products: new Map(),
      taxComponents: new Map(),
      priceRules: [],
      bundles: new Map(),
    }
  }

  const products = await client.product.findMany({
    where: { tenantId, id: { in: ids }, deletedAt: null },
  })

  // Bundles and kits contribute their components to the catalog load, because
  // the components are what actually get priced and issued.
  const bundleRows = await client.bundleComponent.findMany({
    where: { tenantId, bundleProductId: { in: ids } },
  })
  const componentIds = bundleRows.map((row) => row.componentProductId)
  const componentProducts =
    componentIds.length > 0
      ? await client.product.findMany({
          where: { tenantId, id: { in: componentIds }, deletedAt: null },
        })
      : []

  const allProducts = [...products, ...componentProducts]
  const allIds = allProducts.map((product) => product.id)

  const taxRateIds = Array.from(
    new Set(
      allProducts
        .map((product) => product.taxRateId)
        .filter((value): value is string => Boolean(value)),
    ),
  )

  const [taxRates, taxMappings, prices] = await Promise.all([
    taxRateIds.length > 0
      ? client.taxRate.findMany({ where: { tenantId, id: { in: taxRateIds } } })
      : Promise.resolve([]),
    taxRateIds.length > 0
      ? client.finTaxCodeMapping.findMany({
          where: { tenantId, taxRateId: { in: taxRateIds } },
        })
      : Promise.resolve([]),
    allIds.length > 0
      ? client.productPrice.findMany({
          where: {
            tenantId,
            productId: { in: allIds },
            ...(priceListIds.length > 0
              ? { priceListId: { in: [...priceListIds] } }
              : {}),
          },
        })
      : Promise.resolve([]),
  ])

  const finTaxCodeByRate = new Map(
    taxMappings.map((mapping) => [mapping.taxRateId, mapping.taxCodeId]),
  )

  const taxComponents = new Map<string, Array<TaxComponent>>()
  for (const rate of taxRates) {
    taxComponents.set(rate.id, [
      {
        taxCodeId: rate.id,
        code: rate.code,
        rate: rate.rate.toString(),
        isCompound: rate.isCompound,
        isInclusive: rate.isInclusive,
        sequence: rate.isCompound ? 2 : 1,
        finTaxCodeId: finTaxCodeByRate.get(rate.id) ?? null,
      },
    ])
  }

  const bundles = new Map<
    string,
    CatalogBundle['bundles'] extends Map<string, infer V> ? V : never
  >()
  const componentPriceById = new Map(
    componentProducts.map((product) => [product.id, product.defaultPrice]),
  )
  for (const row of bundleRows) {
    const entry = bundles.get(row.bundleProductId) ?? {
      componentType: row.componentType as 'KIT_STATIC' | 'BUNDLE_PRICED',
      components: [],
    }
    entry.components.push({
      componentProductId: row.componentProductId,
      variantId: null,
      quantity: row.quantity.toString(),
      uomId: row.uomId,
      isOptional: row.isOptional,
      listPrice:
        componentPriceById.get(row.componentProductId)?.toString() ?? null,
    })
    bundles.set(row.bundleProductId, entry)
  }

  return {
    products: new Map(
      allProducts.map((product) => [
        product.id,
        {
          id: product.id,
          sku: product.sku,
          name: product.name,
          productType: product.productType,
          trackingPolicy: product.trackingPolicy,
          isStockTracked: product.isStockTracked,
          categoryId: product.categoryId,
          baseUomId: product.baseUomId,
          salesUomId: product.salesUomId,
          defaultPrice: product.defaultPrice,
          standardCost: product.standardCost,
          taxRateId: product.taxRateId,
        },
      ]),
    ),
    taxComponents,
    priceRules: prices.map((price) => ({
      id: price.id,
      priceListId: price.priceListId,
      productId: price.productId,
      variantId: price.variantId,
      uomId: price.uomId,
      minQty: price.minQty.toString(),
      unitPrice: price.unitPrice.toString(),
      taxIncluded: price.taxIncluded,
      validFrom: price.validFrom,
      validTo: price.validTo,
    })),
    bundles,
  }
}

// Retail promotions only: restaurant-scoped rows are excluded so a dine-in
// happy hour never silently discounts a hardware sale.
async function loadRetailPromotions(
  tenantId: string,
  now: Date,
  couponCode: string | null,
  client: PrismaClientLike,
): Promise<{
  rules: Array<PromotionRule>
  couponId: string | null
  couponError: string | null
}> {
  const active = await client.resPromotion.findMany({
    where: {
      tenantId,
      deletedAt: null,
      status: 'ACTIVE',
      appliesTo: { in: ['RETAIL', 'ALL'] },
      OR: [{ startsAt: null }, { startsAt: { lte: now } }],
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    take: 200,
  })

  const rules: Array<PromotionRule> = active
    .filter((row) => row.usageLimit === null || row.usedCount < row.usageLimit)
    .map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      priority: row.priority,
      stacking: row.stacking as 'STACKABLE' | 'EXCLUSIVE',
      conditions: (row.conditions ?? {}) as PromotionRule['conditions'],
      action: row.action as PromotionRule['action'],
    }))

  if (!couponCode) {
    return { rules, couponId: null, couponError: null }
  }

  const coupon = await client.resCoupon.findFirst({
    where: { tenantId, code: couponCode, isActive: true },
  })
  if (!coupon) {
    return {
      rules,
      couponId: null,
      couponError: 'Coupon not found or inactive',
    }
  }
  if (coupon.expiresAt && coupon.expiresAt < now) {
    return { rules, couponId: null, couponError: 'Coupon has expired' }
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return { rules, couponId: null, couponError: 'Coupon is fully used' }
  }

  if (!rules.some((rule) => rule.id === coupon.promotionId)) {
    const promotion = await client.resPromotion.findFirst({
      where: { tenantId, id: coupon.promotionId, deletedAt: null },
    })
    if (!promotion || promotion.status !== 'ACTIVE') {
      return {
        rules,
        couponId: null,
        couponError: 'The coupon promotion is not active',
      }
    }
    rules.push({
      id: promotion.id,
      name: promotion.name,
      kind: promotion.kind,
      priority: promotion.priority,
      stacking: promotion.stacking as 'STACKABLE' | 'EXCLUSIVE',
      conditions: (promotion.conditions ?? {}) as PromotionRule['conditions'],
      action: promotion.action as PromotionRule['action'],
      code: coupon.code,
    })
  }

  return { rules, couponId: coupon.id, couponError: null }
}

export async function priceCart(
  _context: CurrentUserContext,
  tenantId: string,
  input: PriceCartInput,
  client: PrismaClientLike = prisma,
): Promise<PricedCartResult> {
  const now = input.at ? new Date(input.at) : new Date()
  const settings = await getEffectiveSettings(
    tenantId,
    input.registerId,
    client,
  )
  const warehouseId = input.warehouseId ?? settings.defaultWarehouseId

  // Price-list precedence: the customer's own list, then their group's, then the
  // register's, then the tenant default.
  const customer = input.customerId
    ? await client.customer.findFirst({
        where: { tenantId, id: input.customerId, deletedAt: null },
      })
    : null

  const groupPriceListId = input.customerId
    ? ((
        await client.crmCustomerGroupMember.findFirst({
          where: { tenantId, customerId: input.customerId },
          include: { group: true },
        })
      )?.group?.priceListId ?? null)
    : null

  const priceListIds = [
    customer?.priceListId,
    groupPriceListId,
    settings.defaultPriceListId,
  ].filter((value): value is string => Boolean(value))

  const catalog = await loadCatalog(
    tenantId,
    input.lines.map((line) => line.productId),
    priceListIds,
    client,
  )

  // --- Expand bundles, resolve prices ---------------------------------------
  const cartLines: Array<PosCartLine> = []
  const lineMeta: PricedCartResult['lineMeta'] = []

  for (const line of input.lines) {
    const product = catalog.products.get(line.productId)
    if (!product) {
      throw new ValidationError(
        `Product ${line.productId} is not available for sale`,
      )
    }
    const uomId = line.uomId ?? product.salesUomId ?? product.baseUomId

    const resolved = resolveRetailPrice(
      product.defaultPrice?.toString() ?? '0',
      catalog.priceRules,
      {
        productId: product.id,
        variantId: line.variantId ?? null,
        uomId,
        quantity: line.quantity,
        customerPriceListId: customer?.priceListId ?? null,
        customerGroupPriceListId: groupPriceListId,
        registerPriceListId: settings.defaultPriceListId,
        defaultPriceListId: settings.defaultPriceListId,
        now,
      },
    )

    const unitPrice = line.unitPriceOverride ?? resolved.unitPrice
    const taxComponents = product.taxRateId
      ? (catalog.taxComponents.get(product.taxRateId) ?? [])
      : []

    lineMeta.push({
      lineId: line.lineId,
      productId: product.id,
      name: product.name,
      sku: product.sku,
      trackingPolicy: product.trackingPolicy,
      isStockTracked: product.isStockTracked,
      requiresLotOrSerial: product.trackingPolicy !== 'NONE',
      productType: product.productType,
    })

    const bundle = catalog.bundles.get(product.id)
    if (
      bundle &&
      (product.productType === 'BUNDLE' || product.productType === 'KIT')
    ) {
      // A bundle holds no stock of its own — explode it so the components are
      // what get priced and, later, what get issued.
      const explosion = explodeBundle(
        {
          lineId: line.lineId,
          productId: product.id,
          variantId: line.variantId ?? null,
          quantity: line.quantity,
          unitPrice,
          uomId,
        },
        { bundleProductId: product.id, ...bundle },
        settings.roundingPrecision,
      )
      for (const exploded of flattenExplosion(explosion)) {
        const componentProduct = catalog.products.get(exploded.productId)
        cartLines.push({
          lineId: exploded.lineId,
          productId: exploded.productId,
          variantId: exploded.variantId,
          categoryId: componentProduct?.categoryId ?? product.categoryId,
          uomId: exploded.uomId,
          quantity: exploded.quantity,
          unitPrice: exploded.unitPrice,
          originalUnitPrice:
            exploded.isBundleComponent || !line.unitPriceOverride
              ? null
              : resolved.unitPrice,
          manualDiscount: exploded.isBundleComponent
            ? '0'
            : (line.manualDiscount ?? '0'),
          taxComponents: componentProduct?.taxRateId
            ? (catalog.taxComponents.get(componentProduct.taxRateId) ?? [])
            : taxComponents,
          isTaxExempt: line.isTaxExempt ?? false,
          costAtSale: componentProduct?.standardCost?.toString() ?? null,
          isBundleComponent: exploded.isBundleComponent,
          issuesStock:
            exploded.issuesStock && (componentProduct?.isStockTracked ?? false),
          warehouseId,
        })
      }
      continue
    }

    cartLines.push({
      lineId: line.lineId,
      productId: product.id,
      variantId: line.variantId ?? null,
      categoryId: product.categoryId,
      uomId,
      quantity: line.quantity,
      unitPrice,
      originalUnitPrice: line.unitPriceOverride ? resolved.unitPrice : null,
      manualDiscount: line.manualDiscount ?? '0',
      taxComponents,
      isTaxExempt: line.isTaxExempt ?? false,
      costAtSale: product.standardCost?.toString() ?? null,
      isBundleComponent: false,
      issuesStock: product.isStockTracked,
      warehouseId,
    })
  }

  const { rules, couponId, couponError } = await loadRetailPromotions(
    tenantId,
    now,
    input.couponCode ?? null,
    client,
  )

  const charges: Array<PosCartCharge> = (input.charges ?? []).map((charge) => ({
    kind: charge.kind,
    label: charge.label,
    amount: charge.amount,
    isTaxable: charge.isTaxable ?? false,
  }))

  const ctx: CartPricingContext = {
    channel: input.channel ?? 'POS',
    orderType: input.orderType ?? settings.defaultOrderType,
    customerId: input.customerId ?? null,
    warehouseId,
    promotionRules: rules,
    now,
    pricesIncludeTax: settings.pricesIncludeTax,
    taxRoundingLevel: settings.taxRoundingLevel,
    roundingMode: settings.roundingMode,
    precision: settings.roundingPrecision,
    cashRoundingIncrement: settings.cashRoundingIncrement,
  }

  const priced = computeCartTotals(
    cartLines,
    charges,
    input.saleDiscounts ?? [],
    ctx,
  )

  return {
    ...priced,
    currencyCode: settings.currencyCode,
    warehouseId,
    priceListId: priceListIds[0] ?? null,
    couponId,
    couponError,
    lineMeta,
  }
}

// Compare a client-computed total against the authoritative server re-price.
// Used by both the online checkout (reject) and the offline replay (accept, but
// record the variance).
export function comparePricedTotals(
  serverTotal: string,
  clientTotal: string | null | undefined,
  toleranceAmount: string,
): { matches: boolean; difference: string } {
  if (clientTotal === null || clientTotal === undefined) {
    return { matches: true, difference: '0' }
  }
  const difference = dec(serverTotal).minus(dec(clientTotal))
  return {
    matches: difference.abs().lessThanOrEqualTo(dec(toleranceAmount)),
    difference: difference.toString(),
  }
}
