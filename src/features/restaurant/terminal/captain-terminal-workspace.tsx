'use client'

import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { BarChart3, ConciergeBell, ReceiptText, X } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { AccessGuard } from '#/features/auth/access-guard'
import { usePermissions } from '#/features/auth/use-permissions'
import { BranchPicker } from '#/features/restaurant/shared/branch-picker'
import { useBranchSelection } from '#/features/restaurant/shared/use-branches'
import { useRestaurantRealtime } from '#/features/restaurant/shared/use-restaurant-realtime'
import { AnalyticsTab } from '#/features/restaurant/terminal/analytics-tab'
import { NewOrderTab } from '#/features/restaurant/terminal/new-order-tab'
import { OrdersTab } from '#/features/restaurant/terminal/orders-tab'
import { cn } from '#/lib/utils'

// The Captain Order Terminal — a full-screen POS-style workspace where a
// captain runs a whole service: take dine-in/takeaway/delivery orders,
// search/edit/cancel/refund, apply promotions, and watch the day's numbers.
// Shortcuts: F2 pay · F3 orders · `/` menu search · Esc leave the terminal.

type TerminalTab = 'order' | 'orders' | 'analytics'

const TABS: Array<{
  key: TerminalTab
  label: string
  icon: React.ReactNode
  permissions: Array<string>
}> = [
  {
    key: 'order',
    label: 'New Order',
    icon: <ConciergeBell className="size-4" />,
    permissions: ['res.orders.create', 'res.cashier.access'],
  },
  {
    key: 'orders',
    label: 'Orders',
    icon: <ReceiptText className="size-4" />,
    permissions: ['res.orders.view'],
  },
  {
    key: 'analytics',
    label: 'Analytics',
    icon: <BarChart3 className="size-4" />,
    permissions: [
      'res.analytics.view',
      'res.reports.view',
      'res.dashboard.view',
    ],
  },
]

function TerminalScreen() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const { branches, branchId, setBranchId } = useBranchSelection()
  useRestaurantRealtime()

  const [tab, setTab] = React.useState<TerminalTab>('order')
  const [activeOrderId, setActiveOrderId] = React.useState<string | null>(null)
  const [payOpen, setPayOpen] = React.useState(false)
  const searchRef = React.useRef<HTMLInputElement | null>(null)

  const visibleTabs = TABS.filter((candidate) => can(candidate.permissions))
  const branch = branches.find((candidate) => candidate.id === branchId)

  // Keyboard shortcuts.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const inField =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      if (event.key === 'F2' && activeOrderId) {
        event.preventDefault()
        setTab('order')
        setPayOpen(true)
      } else if (event.key === 'F3') {
        event.preventDefault()
        setTab('orders')
      } else if (event.key === '/' && !inField) {
        event.preventDefault()
        setTab('order')
        searchRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [activeOrderId])

  const resumeOrder = (orderId: string) => {
    setActiveOrderId(orderId)
    setTab('order')
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-background">
      {/* Top bar */}
      <header className="ops-topbar flex items-center gap-3 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ConciergeBell className="size-5 text-primary" />
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Captain Terminal
            </p>
            <p className="text-sm font-semibold leading-none">
              {branch?.name ?? 'No branch'}
            </p>
          </div>
        </div>

        <nav className="ms-4 flex items-center gap-1">
          {visibleTabs.map((candidate) => (
            <button
              key={candidate.key}
              type="button"
              onClick={() => setTab(candidate.key)}
              className={cn(
                'flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors',
                tab === candidate.key
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {candidate.icon}
              {candidate.label}
            </button>
          ))}
        </nav>

        <div className="ms-auto flex items-center gap-2">
          <BranchPicker
            branches={branches}
            branchId={branchId}
            onChange={setBranchId}
          />
          <Button
            size="icon-sm"
            variant="ghost"
            title="Leave the terminal (back to dashboard)"
            onClick={() => navigate({ to: '/restaurant/dashboard' })}
          >
            <X />
            <span className="sr-only">Close terminal</span>
          </Button>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-hidden">
        {tab === 'order' ? (
          <NewOrderTab
            branchId={branchId}
            currencyCode={undefined}
            activeOrderId={activeOrderId}
            onOrderChange={setActiveOrderId}
            searchRef={searchRef}
            payOpen={payOpen}
            onPayOpenChange={setPayOpen}
          />
        ) : tab === 'orders' ? (
          <OrdersTab branchId={branchId} onResumeOrder={resumeOrder} />
        ) : (
          <AnalyticsTab branchId={branchId} />
        )}
      </div>
    </div>
  )
}

export function CaptainTerminalWorkspace() {
  const { permissions, roles, isLoading } = usePermissions()

  if (isLoading) {
    return null
  }

  return (
    <AccessGuard
      permissions={[
        'res.orders.create',
        'res.cashier.access',
        'res.orders.view',
      ]}
      userRoles={roles}
      userPermissions={permissions}
      fallback={
        <div className="p-8 text-center text-sm text-muted-foreground">
          You do not have access to the captain terminal.
        </div>
      }
    >
      <TerminalScreen />
    </AccessGuard>
  )
}
