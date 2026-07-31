import { prisma } from '#/server/db/client'
import { dec } from '#/lib/money/decimal'

// Per-warehouse availability for the sell screen.
//
// `getProductStockSummary` in the inventory module answers "how much of this
// product exists across the tenant", which is the wrong question at a till: a
// cashier in Maadi cannot sell what is sitting in the Nasr City stockroom. This
// answers it per warehouse and in one round trip for the whole product grid.
//
// Availability is `onHand - reserved - allocated`, the same expression the
// movement engine's oversell guard uses. Anything else would let the screen
// promise stock that checkout then refuses.

export interface ProductAvailability {
  productId: string
  onHand: string
  reserved: string
  allocated: string
  available: string
}

export async function getPosAvailability(
  tenantId: string,
  warehouseId: string,
  productIds: ReadonlyArray<string>,
): Promise<Record<string, ProductAvailability>> {
  if (productIds.length === 0) {
    return {}
  }

  // Grouped rather than listed: the grain is product x warehouse x location x lot
  // x serial, and the grid only cares about the product total for this store.
  const rows = await prisma.stockBalance.groupBy({
    by: ['productId'],
    where: { tenantId, warehouseId, productId: { in: [...productIds] } },
    _sum: { onHand: true, reserved: true, allocated: true },
  })

  const byProduct: Record<string, ProductAvailability> = {}

  for (const row of rows) {
    const onHand = dec(row._sum.onHand ?? 0)
    const reserved = dec(row._sum.reserved ?? 0)
    const allocated = dec(row._sum.allocated ?? 0)

    byProduct[row.productId] = {
      productId: row.productId,
      onHand: onHand.toFixed(4),
      reserved: reserved.toFixed(4),
      allocated: allocated.toFixed(4),
      available: onHand.minus(reserved).minus(allocated).toFixed(4),
    }
  }

  // Products with no balance row have never been stocked here; report an explicit
  // zero so the grid renders "out of stock" rather than an empty badge.
  for (const productId of productIds) {
    if (!byProduct[productId]) {
      byProduct[productId] = {
        productId,
        onHand: '0.0000',
        reserved: '0.0000',
        allocated: '0.0000',
        available: '0.0000',
      }
    }
  }

  return byProduct
}

// Detailed breakdown for one product: where the stock physically is, plus any
// incoming purchase quantity. Backs the "check stock" panel on the sell screen.
export async function getProductAvailabilityDetail(
  tenantId: string,
  productId: string,
  warehouseId?: string | null,
) {
  const [balances, incoming] = await Promise.all([
    prisma.stockBalance.findMany({
      where: {
        tenantId,
        productId,
        ...(warehouseId ? { warehouseId } : {}),
      },
      orderBy: [{ warehouseId: 'asc' }, { locationId: 'asc' }],
      take: 200,
    }),
    // Confirmed purchase order lines not yet received — "in transit" from the
    // shop floor's point of view.
    prisma.purchaseOrderLine.aggregate({
      where: {
        tenantId,
        productId,
        purchaseOrder: { status: { in: ['CONFIRMED', 'PARTIALLY_RECEIVED'] } },
      },
      _sum: { orderedQty: true, receivedQty: true },
    }),
  ])

  const ordered = dec(incoming._sum.orderedQty ?? 0)
  const received = dec(incoming._sum.receivedQty ?? 0)
  const inbound = ordered.minus(received)

  return {
    productId,
    incoming: inbound.isNegative() ? '0.0000' : inbound.toFixed(4),
    locations: balances.map((balance) => ({
      warehouseId: balance.warehouseId,
      locationId: balance.locationId,
      lotId: balance.lotId,
      serialId: balance.serialId,
      onHand: balance.onHand.toFixed(4),
      reserved: balance.reserved.toFixed(4),
      allocated: balance.allocated.toFixed(4),
      available: dec(balance.onHand)
        .minus(dec(balance.reserved))
        .minus(dec(balance.allocated))
        .toFixed(4),
    })),
  }
}
