import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import { prisma } from '#/server/db/client'
import { getCurrentUserContext } from '#/server/auth/session'
import {
  requirePermission,
  requireTenantAccess,
} from '#/server/auth/tenant-guard'
import type { CurrentUserContext } from '#/types/auth'

// Retail-scoped view of the shared promotion catalogue.
//
// Promotions live in `res_promotions` and are interpreted by the shared
// `promotion-engine`; the `appliesTo` scope is what separates a restaurant offer
// from a retail one. Filtering here rather than building a parallel table means
// a change to how offers are evaluated lands in both modules at once — the table
// keeps its `res_` prefix purely because renaming it would churn every repo and
// test for no functional gain.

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

function discountValueOf(action: unknown): string | null {
  if (!action || typeof action !== 'object') {
    return null
  }
  const value = (action as Record<string, unknown>).value
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : null
}

export const listPosPromotionsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(base.extend({ includeInactive: z.boolean().optional() }))
  .handler(async ({ data }) => {
    await resolveContext(data, ['pos.promotions_view', 'pos.access'])

    const rows = await prisma.resPromotion.findMany({
      where: {
        tenantId: data.tenantId,
        deletedAt: null,
        // RESTAURANT-only offers never apply at a retail till.
        appliesTo: { in: ['RETAIL', 'ALL'] },
        ...(data.includeInactive ? {} : { status: 'ACTIVE' }),
      },
      include: { coupons: { select: { code: true }, take: 1 } },
      orderBy: [{ priority: 'asc' }, { name: 'asc' }],
      take: 200,
    })

    return rows.map((row) => ({
      id: row.id,
      code: row.coupons[0]?.code ?? null,
      name: row.name,
      kind: row.kind,
      scope: row.appliesTo,
      priority: row.priority,
      isActive: row.status === 'ACTIVE',
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      discountValue: discountValueOf(row.action),
      requiresCoupon: row.coupons.length > 0,
      usageCount: row.usedCount,
    }))
  })
