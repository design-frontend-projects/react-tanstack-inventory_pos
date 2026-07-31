import { prisma } from '#/server/db/client'
import { dec } from '#/lib/money/decimal'
import { getEffectiveSettings } from '#/server/pos/config-service'

// The catalog as a till sees it.
//
// The inventory module already lists products, but behind `product.view` — the
// permission for managing the catalogue. A cashier needs to SELL from it, not
// edit it, so this is a separate read gated on `pos.access` that returns only
// what the sell screen renders: name, barcode, price, tax and category.
//
// The same shape backs the offline catalog cache (spec 009 `catalogSyncSchema`),
// which is why it supports a `since` cursor and a version stamp.

export interface PosCatalogProduct {
  id: string
  sku: string
  name: string
  productType: string
  categoryId: string | null
  categoryName: string | null
  baseUomId: string
  salesUomId: string | null
  defaultPrice: string | null
  taxRateId: string | null
  barcodes: Array<string>
  isStockTracked: boolean
  trackingPolicy: string
  isService: boolean
  // An open-price item is rung in with a price the cashier types.
  isOpenPrice: boolean
  imageUrl: string | null
  updatedAt: Date
}

export interface PosCatalogSnapshot {
  version: string
  warehouseId: string | null
  priceListId: string | null
  currencyCode: string
  categories: Array<{ id: string; name: string; parentId: string | null }>
  products: Array<PosCatalogProduct>
  // Price-list overrides keyed by product; the resolver still runs server-side at
  // checkout, these are for the grid and the offline cart.
  prices: Array<{
    productId: string
    variantId: string | null
    priceListId: string
    minQty: string
    unitPrice: string
  }>
  // Carried so an offline till can compute a total that includes tax rather than
  // one that silently undercharges. The server still re-prices on replay; this
  // only has to be close enough that the variance check passes.
  taxRates: Array<{
    id: string
    code: string
    ratePercent: string
    isInclusive: boolean
  }>
}

export async function getPosCatalog(
  tenantId: string,
  input: {
    warehouseId?: string | null
    registerId?: string | null
    since?: string | null
    search?: string | null
    categoryId?: string | null
    take?: number
  } = {},
): Promise<PosCatalogSnapshot> {
  const settings = await getEffectiveSettings(
    tenantId,
    input.registerId ?? null,
  )
  const warehouseId = input.warehouseId ?? settings.defaultWarehouseId ?? null
  const since = input.since ? new Date(input.since) : null

  const [products, categories, prices, taxRates] = await Promise.all([
    prisma.product.findMany({
      where: {
        tenantId,
        isActive: true,
        status: 'ACTIVE',
        deletedAt: null,
        ...(input.categoryId ? { categoryId: input.categoryId } : {}),
        ...(since ? { updatedAt: { gt: since } } : {}),
        ...(input.search
          ? {
              OR: [
                { name: { contains: input.search, mode: 'insensitive' } },
                { sku: { contains: input.search, mode: 'insensitive' } },
                { barcode: { contains: input.search, mode: 'insensitive' } },
                {
                  barcodes: {
                    some: {
                      barcode: { contains: input.search, mode: 'insensitive' },
                    },
                  },
                },
              ],
            }
          : {}),
      },
      // `Product` has a `categoryId` column but no `category` relation, so the
      // name is joined in from the categories query below rather than included.
      include: {
        barcodes: { select: { barcode: true } },
        images: { select: { url: true }, take: 1 },
      },
      orderBy: { name: 'asc' },
      take: input.take ?? 2000,
    }),
    prisma.productCategory.findMany({
      where: { tenantId },
      select: { id: true, name: true, parentId: true },
      orderBy: { name: 'asc' },
      take: 500,
    }),
    prisma.productPrice.findMany({
      where: {
        tenantId,
        priceList: { isActive: true },
        ...(since ? { updatedAt: { gt: since } } : {}),
      },
      select: {
        productId: true,
        variantId: true,
        priceListId: true,
        minQty: true,
        unitPrice: true,
      },
      take: 5000,
    }),
    prisma.taxRate.findMany({
      where: { tenantId, isActive: true, deletedAt: null },
      select: { id: true, code: true, rate: true, isInclusive: true },
      take: 200,
    }),
  ])

  // Version stamp = the newest row the caller has seen. An offline device sends
  // it back as `since` and receives only what changed.
  const newest = products.reduce(
    (latest, product) =>
      product.updatedAt.getTime() > latest
        ? product.updatedAt.getTime()
        : latest,
    since?.getTime() ?? 0,
  )

  const categoryNameById = new Map(
    categories.map((category) => [category.id, category.name]),
  )

  return {
    version: new Date(newest || Date.now()).toISOString(),
    warehouseId,
    priceListId: settings.defaultPriceListId,
    currencyCode: settings.currencyCode,
    categories,
    products: products.map((product) => ({
      id: product.id,
      sku: product.sku,
      name: product.name,
      productType: product.productType,
      categoryId: product.categoryId,
      categoryName: product.categoryId
        ? (categoryNameById.get(product.categoryId) ?? null)
        : null,
      baseUomId: product.baseUomId,
      salesUomId: product.salesUomId,
      defaultPrice: product.defaultPrice?.toString() ?? null,
      taxRateId: product.taxRateId,
      barcodes: [
        ...(product.barcode ? [product.barcode] : []),
        ...product.barcodes.map((entry: { barcode: string }) => entry.barcode),
      ],
      isStockTracked: product.isStockTracked,
      trackingPolicy: product.trackingPolicy,
      // A service has nothing to weigh or count; everything else is rung by
      // quantity. There is no dedicated scale product type in the schema.
      isService: product.productType === 'SERVICE',
      // No price on file means the cashier is expected to key one in, which is
      // exactly how open-price items (deli counter, custom work) behave.
      isOpenPrice:
        product.defaultPrice === null || dec(product.defaultPrice).isZero(),
      imageUrl: product.images[0]?.url ?? null,
      updatedAt: product.updatedAt,
    })),
    prices: prices.map((price) => ({
      productId: price.productId,
      variantId: price.variantId,
      priceListId: price.priceListId,
      minQty: price.minQty.toString(),
      unitPrice: price.unitPrice.toString(),
    })),
    taxRates: taxRates.map((rate) => ({
      id: rate.id,
      code: rate.code,
      ratePercent: rate.rate.toString(),
      isInclusive: rate.isInclusive,
    })),
  }
}

// Barcode resolution is its own call: a scan must be a single indexed lookup, not
// a filter over the whole catalogue.
export async function resolveBarcode(
  tenantId: string,
  barcode: string,
): Promise<{ productId: string; variantId: string | null } | null> {
  const [direct, linked] = await Promise.all([
    prisma.product.findFirst({
      where: { tenantId, barcode, isActive: true, deletedAt: null },
      select: { id: true },
    }),
    prisma.productBarcode.findFirst({
      where: { tenantId, barcode },
      select: { productId: true, variantId: true },
    }),
  ])

  if (direct) {
    return { productId: direct.id, variantId: null }
  }
  if (linked) {
    return { productId: linked.productId, variantId: linked.variantId }
  }
  return null
}

// Customer lookup for the sell screen, gated on POS permissions rather than the
// CRM module's.
export async function searchPosCustomers(
  tenantId: string,
  search: string,
  take = 20,
) {
  const rows = await prisma.customer.findMany({
    where: {
      tenantId,
      isActive: true,
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { code: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      code: true,
      name: true,
      phone: true,
      email: true,
      priceListId: true,
      creditLimit: true,
      loyaltyPoints: true,
    },
    orderBy: { name: 'asc' },
    take,
  })

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    phone: row.phone,
    email: row.email,
    priceListId: row.priceListId,
    creditLimit: row.creditLimit?.toString() ?? null,
    loyaltyPoints: row.loyaltyPoints,
  }))
}
