'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getAccessToken } from '#/features/auth/browser-auth'
import { usePreferencesStore } from '#/features/preferences/preferences-store'

// Shared TanStack Query plumbing for the POS module. Every POS server function
// takes the same `{ accessToken, tenantId }` envelope, so these helpers remove
// that boilerplate from the hooks in features/pos and keep cache keys
// tenant-scoped (switching workspace never shows another store's sales).

export interface PosAuth {
  accessToken: string
  tenantId: string
}

export type PosServerFn<TInput, TResult> = (opts: {
  data: TInput
}) => Promise<TResult>

async function requireAccessToken(): Promise<string> {
  const accessToken = await getAccessToken()
  if (!accessToken) {
    throw new Error('You must be signed in to use the POS.')
  }

  return accessToken
}

export function usePosTenantId(): string | null {
  return usePreferencesStore((state) => state.activeTenantId)
}

// `TData` is inferred straight from the server function's own input type, and
// callers pass everything except the auth envelope. Inferring through an
// intersection (`TInput & PosAuth`) would collapse TInput to the whole object
// and force callers to re-supply the token.
export type PosInput<TData> = Omit<TData, keyof PosAuth>

export function usePosQuery<TData extends PosAuth, TResult>(
  keyParts: ReadonlyArray<unknown>,
  serverFn: PosServerFn<TData, TResult>,
  input?: PosInput<TData>,
  options: {
    enabled?: boolean
    staleTimeMs?: number
    refetchIntervalMs?: number
  } = {},
) {
  const tenantId = usePosTenantId()

  return useQuery({
    queryKey: ['pos', ...keyParts, tenantId, input ?? null],
    enabled: Boolean(tenantId) && options.enabled !== false,
    staleTime: options.staleTimeMs,
    refetchInterval: options.refetchIntervalMs,
    queryFn: async () =>
      serverFn({
        data: {
          ...(input ?? {}),
          accessToken: await requireAccessToken(),
          tenantId: tenantId as string,
        } as TData,
      }),
  })
}

// Mutations invalidate whole key prefixes (`['pos', 'sales', tenantId]`) so a
// checkout refreshes every list/dashboard view built on that data.
export function usePosMutation<TData extends PosAuth, TResult>(
  serverFn: PosServerFn<TData, TResult>,
  invalidatePrefixes: ReadonlyArray<string>,
) {
  const queryClient = useQueryClient()
  const tenantId = usePosTenantId()

  return useMutation({
    mutationFn: async (input: PosInput<TData>) => {
      if (!tenantId) {
        throw new Error('Select a workspace before using the POS.')
      }

      return serverFn({
        data: {
          ...input,
          accessToken: await requireAccessToken(),
          tenantId,
        } as TData,
      })
    },
    onSuccess: () => {
      for (const prefix of invalidatePrefixes) {
        queryClient.invalidateQueries({ queryKey: ['pos', prefix] })
      }
    },
  })
}

// Cache-key prefixes, kept in one place so a mutation cannot invalidate a
// mistyped key that silently never refreshes. `use-pos-realtime` maps broadcast
// scopes onto these same strings.
export const POS_KEYS = {
  sales: 'sales',
  sale: 'sale',
  parked: 'parked',
  sessions: 'sessions',
  cashMovements: 'cash-movements',
  drawerCounts: 'drawer-counts',
  shiftReports: 'shift-reports',
  registers: 'registers',
  devices: 'devices',
  storeProfiles: 'store-profiles',
  settings: 'settings',
  paymentMethods: 'payment-methods',
  reasonCodes: 'reason-codes',
  receiptTemplates: 'receipt-templates',
  receipt: 'receipt',
  overrides: 'overrides',
  dashboard: 'dashboard',
  reports: 'reports',
  giftCards: 'gift-cards',
  storeCredit: 'store-credit',
  promotions: 'promotions',
  availability: 'availability',
  catalog: 'catalog',
  customers: 'customers',
  loyalty: 'loyalty',
  layaways: 'layaways',
  quotes: 'quotes',
  syncLog: 'sync-log',
} as const

export type PosKey = (typeof POS_KEYS)[keyof typeof POS_KEYS]
