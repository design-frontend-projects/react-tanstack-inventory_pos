import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { NotFoundError } from '#/server/auth/errors'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import { createAuditLog } from '#/server/repos/audit-log-repo'
import { prisma } from '#/server/db/client'
import * as availabilityService from '#/server/pos/availability-service'
import * as reportService from '#/server/pos/report-service'
import { buildReceiptDocument } from '#/server/pos/receipt-render'
import * as configRepo from '#/server/repos/pos-config-repo'
import * as saleRepo from '#/server/repos/pos-sale-repo'
import { posReportFilterSchema } from '#/features/pos/config-validation'
import type { CurrentUserContext } from '#/types/auth'

// Dashboard, reports, availability and receipts.

const base = z.object({
  accessToken: z.string().min(1),
  tenantId: z.string().uuid(),
})

async function resolveContext(
  data: { accessToken: string; tenantId: string },
  permission: Array<string> | string,
): Promise<CurrentUserContext> {
  return requirePermission(
    requireTenantAccess(
      await getCurrentUserContext({
        accessToken: data.accessToken,
        tenantId: data.tenantId,
      }),
      data.tenantId,
    ),
    permission,
  )
}

// Store addresses are free-form JSON. Print the recognisable parts in a sane
// order and ignore anything else rather than guessing at a schema.
function flattenAddress(value: unknown): string | null {
  if (typeof value === 'string') {
    return value
  }
  if (!value || typeof value !== 'object') {
    return null
  }

  const record = value as Record<string, unknown>
  const parts = [
    'line1',
    'line2',
    'street',
    'district',
    'city',
    'governorate',
    'country',
  ]
    .map((key) => record[key])
    .filter(
      (part): part is string => typeof part === 'string' && part.length > 0,
    )

  return parts.length > 0 ? parts.join(', ') : null
}

function toFilter(filter: z.infer<typeof posReportFilterSchema> | undefined) {
  return {
    from: filter?.from ? new Date(filter.from) : undefined,
    to: filter?.to ? new Date(filter.to) : undefined,
    registerId: filter?.registerId ?? undefined,
    warehouseId: filter?.warehouseId ?? undefined,
    cashierProfileId: filter?.cashierProfileId ?? undefined,
  }
}

// --- Dashboard & reports -----------------------------------------------------

export const getPosDashboardServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ filters: posReportFilterSchema.optional() }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.dashboard_view')
    return reportService.getDashboardSnapshot(
      context,
      data.tenantId,
      toFilter(data.filters),
    )
  })

export const runPosReportServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      filters: posReportFilterSchema.optional(),
      groupBy: z.enum(['day', 'register', 'cashier', 'hour']).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'pos.reports_view')
    return reportService.runReport(context, data.tenantId, {
      ...toFilter(data.filters),
      groupBy: data.groupBy,
    })
  })

// Loss-prevention view: every exception granted in the period.
export const runPosOverrideReportServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ filters: posReportFilterSchema.optional() }))
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.reports_view', 'pos.approve_override'])
    return reportService.runOverrideReport(
      data.tenantId,
      toFilter(data.filters),
    )
  })

// --- Availability ------------------------------------------------------------

export const getPosAvailabilityServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      warehouseId: z.string().uuid(),
      productIds: z.array(z.string().uuid()).min(1).max(500),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.access')
    return availabilityService.getPosAvailability(
      data.tenantId,
      data.warehouseId,
      data.productIds,
    )
  })

export const getPosProductAvailabilityServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(
    base.extend({
      productId: z.string().uuid(),
      warehouseId: z.string().uuid().nullish(),
    }),
  )
  .handler(async ({ data }) => {
    await resolveContext(data, 'pos.access')
    return availabilityService.getProductAvailabilityDetail(
      data.tenantId,
      data.productId,
      data.warehouseId,
    )
  })

// --- Receipts ----------------------------------------------------------------

// Returns the receipt as a structured block list; the client renders it to a
// print window. Reprints are counted and audited because "print me another copy"
// is a well-worn route to a fraudulent return.
export const getPosReceiptServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    base.extend({
      saleId: z.string().uuid(),
      templateCode: z.string().max(40).nullish(),
      isReprint: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveContext(
      data,
      data.isReprint ? 'pos.reprint_receipt' : 'pos.access',
    )

    const sale = await saleRepo.findSaleById(data.tenantId, data.saleId)
    if (!sale) {
      throw new NotFoundError('Sale not found')
    }

    const [template, storeProfile] = await Promise.all([
      data.templateCode
        ? configRepo
            .listReceiptTemplates(data.tenantId)
            .then(
              (rows) =>
                rows.find((row) => row.code === data.templateCode) ?? null,
            )
        : configRepo.findDefaultReceiptTemplate(data.tenantId, 'SALE'),
      configRepo.findStoreProfile(data.tenantId, sale.warehouseId),
    ])

    if (data.isReprint) {
      await prisma.posSale.update({
        where: { id: sale.id },
        data: { printCount: { increment: 1 }, lastPrintedAt: new Date() },
      })
      await createAuditLog({
        tenantId: data.tenantId,
        actorProfileId: context.profileId,
        actorEmail: context.email,
        actionKey: 'pos.reprint_receipt',
        entityType: 'pos_sale',
        entityId: sale.id,
        newValues: { documentNumber: sale.documentNumber },
      })
    }

    return buildReceiptDocument(
      {
        documentNumber: sale.documentNumber,
        receiptNumber: sale.receiptNumber,
        saleDate: sale.saleDate,
        customerName: sale.customerNameSnapshot,
        currencyCode: sale.currencyCode,
        subtotal: sale.subtotal.toString(),
        discountTotal: sale.discountTotal.toString(),
        taxTotal: sale.taxTotal.toString(),
        serviceChargeTotal: sale.serviceChargeTotal.toString(),
        deliveryFee: sale.deliveryFee.toString(),
        tipTotal: sale.tipTotal.toString(),
        roundingTotal: sale.roundingTotal.toString(),
        grandTotal: sale.grandTotal.toString(),
        amountPaid: sale.amountPaid.toString(),
        changeDue: sale.changeDue.toString(),
        isReprint: data.isReprint ?? false,
        isRefund: sale.saleKind === 'RETURN',
        lines: sale.lines.map((line) => ({
          name: line.itemNameSnapshot ?? line.productId,
          sku: line.skuSnapshot,
          quantity: line.quantity.toString(),
          unitPrice: line.unitPrice.toString(),
          originalUnitPrice: line.originalUnitPrice?.toString() ?? null,
          discountTotal: line.discount.toString(),
          lineTotal: line.lineTotal.toString(),
        })),
        payments: sale.payments.map((payment) => ({
          label: payment.splitLabel ?? payment.method,
          amount: payment.amount.toString(),
          reference: payment.reference,
        })),
      },
      // A tenant that has not designed a receipt still has to be able to hand the
      // customer something, so both of these fall back to a plain ticket rather
      // than failing the sale.
      template
        ? {
            name: template.name,
            // The Prisma enum and the renderer's literal union carry the same
            // members; the renderer is deliberately Prisma-free.
            paperWidth: template.paperWidth as '58MM' | '80MM' | 'A4',
            headerText: template.headerText,
            footerText: template.footerText,
            showLogo: template.showLogo,
            logoUrl: template.logoUrl,
            showTaxBreakdown: template.showTaxBreakdown,
            showCashier: template.showCashier,
            showCustomer: template.showCustomer,
            showBarcode: template.showBarcode,
            showQr: template.showQr,
            showLoyalty: template.showLoyalty,
            qrPayloadTemplate: template.qrPayloadTemplate,
          }
        : {
            name: 'Default',
            paperWidth: '80MM',
            showLogo: false,
            showTaxBreakdown: true,
            showCashier: true,
            showCustomer: true,
            showBarcode: true,
            showQr: false,
            showLoyalty: false,
          },
      storeProfile
        ? {
            legalName: storeProfile.legalName,
            taxRegistrationNo: storeProfile.taxRegistrationNo,
            // The address is stored as free-form JSON so a tenant can model it
            // however their jurisdiction prints it; flatten to one line here.
            addressLine: flattenAddress(storeProfile.addressJson),
            phone: storeProfile.phone,
            receiptHeader: storeProfile.receiptHeader,
          }
        : { legalName: 'Receipt' },
    )
  })
