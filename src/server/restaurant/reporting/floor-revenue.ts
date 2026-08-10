import { prisma } from '#/server/db/client'
import { Prisma } from '#/server/db/generated/prisma/client'
import {
  averageTicket,
  fillDailySeries,
} from '#/server/restaurant/reporting/reporting-utils'
import type { CurrentUserContext } from '#/types/auth'

// Captain-terminal analytics that the base reporting service does not cover:
// revenue per dining area (floor) and a day/week-bucketed trend. Read-only
// tenant-scoped SELECTs; money crosses the wire as strings; raw SQL uses the
// DB-mapped lowercase enum literals (see reporting-service.ts header).

function branchFilter(branchId?: string) {
  return branchId
    ? Prisma.sql`AND o.branch_id = ${branchId}::uuid`
    : Prisma.empty
}

export interface DiningAreaRevenueRow {
  diningAreaId: string
  diningAreaName: string
  orders: number
  guests: number
  sales: string
  averageTicket: string
}

// Dine-in revenue rolled up per dining area (orders reach areas through
// table -> section -> area).
export async function getFloorRevenueBreakdown(
  _context: CurrentUserContext,
  tenantId: string,
  input: { branchId?: string; from: string; to: string },
): Promise<Array<DiningAreaRevenueRow>> {
  const from = new Date(input.from)
  const to = new Date(input.to)
  const branch = branchFilter(input.branchId)

  const rows = await prisma.$queryRaw<
    Array<{
      area_id: string
      area_name: string
      orders: number
      guests: number
      sales: string
    }>
  >(Prisma.sql`
    SELECT a.id AS area_id, a.name AS area_name,
           COUNT(*)::int AS orders,
           COALESCE(SUM(o.guest_count), 0)::int AS guests,
           COALESCE(SUM(o.grand_total), 0)::text AS sales
    FROM res_orders o
    JOIN res_tables t ON t.id = o.table_id
    JOIN res_table_sections s ON s.id = t.section_id
    JOIN res_dining_areas a ON a.id = s.dining_area_id
    WHERE o.tenant_id = ${tenantId}::uuid
      AND o.deleted_at IS NULL
      AND o.status = 'completed'
      AND o.order_type = 'dine_in'
      AND o.completed_at >= ${from} AND o.completed_at < ${to}
      ${branch}
    GROUP BY a.id, a.name
    ORDER BY SUM(o.grand_total) DESC
  `)

  return rows.map((row) => ({
    diningAreaId: row.area_id,
    diningAreaName: row.area_name,
    orders: row.orders,
    guests: row.guests,
    sales: row.sales,
    averageTicket: averageTicket(row.sales, row.orders),
  }))
}

export interface RevenueBucketPoint {
  date: string
  sales: string
  orders: number
}

// Completed-order revenue bucketed by day or ISO week. The bucket becomes a
// whitelisted SQL literal — NEVER interpolate the caller's string directly.
export async function getRevenueBuckets(
  _context: CurrentUserContext,
  tenantId: string,
  input: {
    branchId?: string
    from: string
    to: string
    bucket: 'day' | 'week'
  },
): Promise<Array<RevenueBucketPoint>> {
  const from = new Date(input.from)
  const to = new Date(input.to)
  const branch = branchFilter(input.branchId)
  const bucketSql =
    input.bucket === 'week' ? Prisma.sql`'week'` : Prisma.sql`'day'`

  const rows = await prisma.$queryRaw<
    Array<{ bucket: Date; sales: string; orders: number }>
  >(Prisma.sql`
    SELECT date_trunc(${bucketSql}, o.completed_at) AS bucket,
           COALESCE(SUM(o.grand_total), 0)::text AS sales,
           COUNT(*)::int AS orders
    FROM res_orders o
    WHERE o.tenant_id = ${tenantId}::uuid
      AND o.deleted_at IS NULL
      AND o.status = 'completed'
      AND o.completed_at >= ${from} AND o.completed_at < ${to}
      ${branch}
    GROUP BY 1
    ORDER BY 1
  `)

  const mapped = rows.map((row) => ({
    date: row.bucket.toISOString().slice(0, 10),
    sales: row.sales,
    orders: row.orders,
  }))

  // Day buckets fill the calendar so trend lines show zero days; week buckets
  // stay sparse (a zero week chart segment reads as a data error, not a trend).
  return input.bucket === 'day'
    ? fillDailySeries(mapped, input.from, input.to)
    : mapped
}
