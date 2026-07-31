'use client'

import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getSupabaseBrowserClient } from '#/lib/supabase/client'
import { usePosTenantId, POS_KEYS } from '#/features/pos/shared/use-pos-query'

// Live updates for the POS screens.
//
// The server broadcasts INVALIDATION SIGNALS only — never row data — so the
// security boundary stays in the guarded server functions: a subscriber learns
// that "something in sales changed" and refetches through a call that checks its
// permissions, rather than being handed rows it may not be allowed to see.

export type PosRealtimeScope =
  | 'sales'
  | 'sessions'
  | 'cash'
  | 'parked'
  | 'sync'
  | 'settings'

// One scope fans out to every query prefix it could have invalidated. Coarse on
// purpose: a busy store rings several sales a second, and a finer signal would
// spend the channel quota describing individual keystrokes.
const SCOPE_QUERY_PREFIXES: Record<PosRealtimeScope, Array<string>> = {
  sales: [POS_KEYS.sales, POS_KEYS.sale, POS_KEYS.dashboard, POS_KEYS.reports],
  sessions: [
    POS_KEYS.sessions,
    POS_KEYS.shiftReports,
    POS_KEYS.drawerCounts,
    POS_KEYS.dashboard,
  ],
  cash: [POS_KEYS.cashMovements, POS_KEYS.sessions, POS_KEYS.dashboard],
  parked: [POS_KEYS.parked, POS_KEYS.dashboard],
  sync: [POS_KEYS.syncLog, POS_KEYS.sales],
  settings: [
    POS_KEYS.settings,
    POS_KEYS.registers,
    POS_KEYS.paymentMethods,
    POS_KEYS.reasonCodes,
    POS_KEYS.receiptTemplates,
  ],
}

export function usePosRealtime(scopes: ReadonlyArray<PosRealtimeScope>): void {
  const tenantId = usePosTenantId()
  const queryClient = useQueryClient()

  // Stringified so a caller passing an inline array does not resubscribe on
  // every render.
  const scopeKey = scopes.join(',')

  React.useEffect(() => {
    if (!tenantId) {
      return
    }

    const supabase = getSupabaseBrowserClient()
    if (!supabase) {
      return
    }

    const watched = new Set(scopeKey.split(',').filter(Boolean))
    const channel = supabase.channel(`pos:${tenantId}`)

    channel.on(
      'broadcast',
      { event: 'invalidate' },
      (message: { payload?: { scope?: string } }) => {
        const scope = message.payload?.scope
        if (!scope || !watched.has(scope)) {
          return
        }
        for (const prefix of SCOPE_QUERY_PREFIXES[scope as PosRealtimeScope] ??
          []) {
          void queryClient.invalidateQueries({ queryKey: ['pos', prefix] })
        }
      },
    )

    void channel.subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [tenantId, scopeKey, queryClient])
}
