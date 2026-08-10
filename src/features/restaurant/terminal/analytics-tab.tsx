'use client'

import * as React from 'react'
import { StatCard } from '#/components/data/stat-card'
import { FilterTabs } from '#/components/data/filter-bar'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import { SimpleLineChart } from '#/components/charts/simple-line-chart'
import { WorkspacePanel } from '#/components/layout/workspace-page'
import {
  useDaysRange,
  useRestaurantDashboard,
  useTodayRange,
} from '#/features/restaurant/dashboard/use-dashboard'
import { formatMoney, titleCase } from '#/features/restaurant/shared/format'
import { useFloorRevenue } from '#/features/restaurant/terminal/use-terminal'

// Analytics for the people running the floor: today vs the trailing weeks,
// revenue and orders per service type, per channel, per dining area (floor),
// the sales trend (day/week), and the best sellers — all derived server-side.

type RangeKey = 'today' | '7d' | '30d'

export function AnalyticsTab({ branchId }: { branchId: string | null }) {
  const [rangeKey, setRangeKey] = React.useState<RangeKey>('today')
  const [bucket, setBucket] = React.useState<'day' | 'week'>('day')

  const todayRange = useTodayRange()
  const weekRange = useDaysRange(7)
  const monthRange = useDaysRange(30)
  const range =
    rangeKey === 'today'
      ? todayRange
      : rangeKey === '7d'
        ? weekRange
        : monthRange

  const input = branchId ? { branchId, ...range } : null
  const dashboardQuery = useRestaurantDashboard(input)
  const floorQuery = useFloorRevenue(
    { branchId: branchId ?? undefined, ...range, bucket },
    Boolean(branchId),
  )

  const snapshot = dashboardQuery.data
  const floor = floorQuery.data

  const serviceMixData = (snapshot?.serviceMix ?? []).map((row) => ({
    type: titleCase(row.orderType),
    orders: row.orders,
    sales: Number(row.sales),
  }))
  const areaData = (floor?.byArea ?? []).map((row) => ({
    area: row.diningAreaName,
    sales: Number(row.sales),
    orders: row.orders,
  }))
  const trendData = (floor?.trend ?? []).map((point) => ({
    date: point.date,
    sales: Number(point.sales),
    orders: point.orders,
  }))
  const topItems = (snapshot?.topItems ?? []).map((row) => ({
    item: row.name,
    quantity: Number(row.quantity),
    sales: Number(row.sales),
  }))

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FilterTabs
          tabs={[
            { value: 'today', label: 'Today' },
            { value: '7d', label: '7 days' },
            { value: '30d', label: '30 days' },
          ]}
          value={rangeKey}
          onChange={(value) => setRangeKey(value as RangeKey)}
        />
        <FilterTabs
          tabs={[
            { value: 'day', label: 'Daily' },
            { value: 'week', label: 'Weekly' },
          ]}
          value={bucket}
          onChange={(value) => setBucket(value as 'day' | 'week')}
        />
      </div>

      {/* KPI row */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Revenue"
          value={formatMoney(snapshot?.todaySales ?? 0)}
          hint={`${snapshot?.todayOrders ?? 0} orders`}
        />
        <StatCard
          label="Average ticket"
          value={formatMoney(snapshot?.averageTicket ?? 0)}
          hint={`${snapshot?.todayGuests ?? 0} guests`}
        />
        <StatCard
          label="Open orders"
          value={String(snapshot?.openOrders ?? 0)}
          hint={`${snapshot?.kitchenQueue ?? 0} in the kitchen`}
        />
        <StatCard
          label="Discounts given"
          value={formatMoney(snapshot?.todayDiscounts ?? 0)}
          hint={`Tips ${formatMoney(snapshot?.todayTips ?? 0)}`}
        />
      </div>

      {/* Sales trend */}
      <WorkspacePanel
        eyebrow="Trend"
        title={bucket === 'day' ? 'Daily sales trend' : 'Weekly sales trend'}
        description="Completed orders in the selected range"
      >
        {trendData.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No completed orders in this range yet.
          </p>
        ) : (
          <SimpleLineChart
            data={trendData}
            xKey="date"
            series={[
              { key: 'sales', label: 'Sales' },
              { key: 'orders', label: 'Orders' },
            ]}
          />
        )}
      </WorkspacePanel>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* Revenue by order type */}
        <WorkspacePanel
          eyebrow="Mix"
          title="Revenue by service type"
          description="Dine-in vs takeaway vs delivery"
        >
          {serviceMixData.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nothing sold in this range yet.
            </p>
          ) : (
            <SimpleBarChart
              data={serviceMixData}
              xKey="type"
              series={[
                { key: 'sales', label: 'Sales' },
                { key: 'orders', label: 'Orders' },
              ]}
            />
          )}
        </WorkspacePanel>

        {/* Revenue by floor */}
        <WorkspacePanel
          eyebrow="Floors"
          title="Revenue by floor"
          description="Dine-in revenue per dining area"
        >
          {areaData.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No dine-in revenue in this range yet.
            </p>
          ) : (
            <SimpleBarChart
              data={areaData}
              xKey="area"
              horizontal
              series={[{ key: 'sales', label: 'Sales' }]}
            />
          )}
        </WorkspacePanel>
      </div>

      {/* Best sellers */}
      <WorkspacePanel
        eyebrow="Items"
        title="Best sellers"
        description="Top items by quantity in the selected range"
      >
        {topItems.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No items sold in this range yet.
          </p>
        ) : (
          <SimpleBarChart
            data={topItems}
            xKey="item"
            horizontal
            series={[
              { key: 'quantity', label: 'Qty sold' },
              { key: 'sales', label: 'Sales' },
            ]}
          />
        )}
      </WorkspacePanel>
    </div>
  )
}
