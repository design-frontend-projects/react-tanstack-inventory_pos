'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { usePreferencesStore } from '#/features/preferences/preferences-store'
import { platformPayload } from '#/features/platform/use-platform-base'
import type {
  TenantCreateInput,
  TenantLifecycleInput,
  TenantListInput,
  TenantUpdateInput,
} from '#/features/platform/platform-validation'
import {
  addTenantDomainServerFn,
  createPlatformTenantServerFn,
  endImpersonationServerFn,
  getPlatformTenantDetailServerFn,
  listPlatformTenantsServerFn,
  recomputeTenantUsageServerFn,
  setTenantLimitOverrideServerFn,
  startImpersonationServerFn,
  tenantLifecycleServerFn,
  transferTenantOwnershipServerFn,
  updatePlatformTenantServerFn,
  updateTenantDomainServerFn,
} from '#/features/platform/tenant-server-functions'

// Query keys follow the `['plat-<resource>', ...args]` convention.

export type PlatTenantListPayload = Awaited<
  ReturnType<typeof listPlatformTenantsServerFn>
>
export type PlatTenantRow = PlatTenantListPayload['rows'][number]
export type PlatTenantDetailPayload = Awaited<
  ReturnType<typeof getPlatformTenantDetailServerFn>
>

export function usePlatTenants(filters: TenantListInput) {
  return useQuery({
    queryKey: ['plat-tenants', filters],
    queryFn: async () =>
      listPlatformTenantsServerFn({
        data: { ...(await platformPayload()), input: filters },
      }),
    placeholderData: (previous) => previous,
  })
}

export function usePlatTenantDetail(tenantId: string | null) {
  return useQuery({
    queryKey: ['plat-tenant', tenantId],
    queryFn: async () =>
      getPlatformTenantDetailServerFn({
        data: { ...(await platformPayload()), input: { tenantId: tenantId! } },
      }),
    enabled: Boolean(tenantId),
  })
}

export function usePlatTenantMutations() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const setActiveTenantId = usePreferencesStore(
    (state) => state.setActiveTenantId,
  )
  const clearActiveTenant = usePreferencesStore((state) => state.clear)

  const invalidateTenants = (tenantId?: string) => {
    void queryClient.invalidateQueries({ queryKey: ['plat-tenants'] })
    void queryClient.invalidateQueries({ queryKey: ['plat-dashboard'] })
    if (tenantId) {
      void queryClient.invalidateQueries({ queryKey: ['plat-tenant', tenantId] })
    }
  }

  const createTenant = useMutation({
    mutationFn: async (input: TenantCreateInput) =>
      createPlatformTenantServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: () => invalidateTenants(),
  })

  const updateTenant = useMutation({
    mutationFn: async (input: TenantUpdateInput) =>
      updatePlatformTenantServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidateTenants(detail.id),
  })

  const lifecycleAction = useMutation({
    mutationFn: async (input: TenantLifecycleInput) =>
      tenantLifecycleServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (result) => invalidateTenants(result.tenantId),
  })

  const transferOwnership = useMutation({
    mutationFn: async (input: { tenantId: string; newOwnerEmail: string }) =>
      transferTenantOwnershipServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidateTenants(detail.id),
  })

  const setLimitOverride = useMutation({
    mutationFn: async (input: {
      tenantId: string
      limitCode: string
      limitValue: number | null
      note?: string | null
    }) =>
      setTenantLimitOverrideServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidateTenants(detail.id),
  })

  const addDomain = useMutation({
    mutationFn: async (input: {
      tenantId: string
      domain: string
      isPrimary: boolean
    }) =>
      addTenantDomainServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidateTenants(detail.id),
  })

  const updateDomain = useMutation({
    mutationFn: async (input: {
      domainId: string
      action: 'verify' | 'disable' | 'make_primary' | 'delete'
    }) =>
      updateTenantDomainServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidateTenants(detail.id),
  })

  const recomputeUsage = useMutation({
    mutationFn: async (input: { tenantId: string }) =>
      recomputeTenantUsageServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidateTenants(detail.id),
  })

  // Impersonation: after the audited session is created server-side, point the
  // local active tenant at the target and re-bootstrap — the session bootstrap
  // synthesizes tenant access while the impersonation session is live.
  const startImpersonation = useMutation({
    mutationFn: async (input: { tenantId: string; reason?: string | null }) =>
      startImpersonationServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (session) => {
      setActiveTenantId(session.tenantId)
      void queryClient.invalidateQueries({
        queryKey: ['auth', 'session-bootstrap'],
      })
      void navigate({ to: '/dashboard' })
    },
  })

  const endImpersonation = useMutation({
    mutationFn: async (input: { tenantId?: string | null }) =>
      endImpersonationServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: () => {
      clearActiveTenant()
      void queryClient.invalidateQueries({
        queryKey: ['auth', 'session-bootstrap'],
      })
      void navigate({ to: '/platform/tenants' })
    },
  })

  return {
    createTenant,
    updateTenant,
    lifecycleAction,
    transferOwnership,
    setLimitOverride,
    addDomain,
    updateDomain,
    recomputeUsage,
    startImpersonation,
    endImpersonation,
  }
}
