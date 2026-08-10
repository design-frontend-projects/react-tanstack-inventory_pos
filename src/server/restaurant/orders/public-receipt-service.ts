import { prisma } from '#/server/db/client'
import { buildOrderInvoiceDocument } from '#/server/restaurant/orders/invoice-render'
import type { OrderInvoiceDocument } from '#/server/restaurant/orders/invoice-render'
import { loadOrderDocumentInput } from '#/server/restaurant/orders/invoice-service'

// Public (unauthenticated) receipt lookup — the token IS the entire
// authorization. Rules this file must never break:
//   * every failure mode returns null — a caller can never distinguish "no
//     such token" from "order not settled" from "order deleted",
//   * the returned document is built with isPublic, which suppresses staff
//     names and internal references,
//   * no tenant id, customer id, or profile id ever crosses this boundary —
//     the document projects display fields only, it never spreads a row.

export async function getPublicReceipt(
  token: string,
): Promise<OrderInvoiceDocument | null> {
  if (token.length < 20 || token.length > 200) {
    return null
  }

  const order = await prisma.resOrder.findFirst({
    where: {
      receiptToken: token,
      deletedAt: null,
      status: { in: ['COMPLETED', 'REFUNDED'] },
    },
    select: { id: true, tenantId: true },
  })
  if (!order) {
    return null
  }

  try {
    const loaded = await loadOrderDocumentInput(order.tenantId, order.id)
    return buildOrderInvoiceDocument(
      loaded.order,
      loaded.template,
      loaded.branch,
      {
        isPublic: true,
        shareUrl: null, // the viewer is already ON the shared page — no QR loop
      },
    )
  } catch {
    return null
  }
}
