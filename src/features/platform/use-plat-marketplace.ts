'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { platformPayload } from '#/features/platform/use-platform-base'
import {
  listMarketplaceModulesServerFn,
  listTenantModuleStatesServerFn,
  setTenantModuleStateServerFn,
  updateMarketplaceModuleServerFn,
} from '#/features/platform/marketplace-server-functions'

export type PlatMarketplacePayload = Awaited<
  ReturnType<typeof listMarketplaceModulesServerFn>
>
export type PlatMarketplaceModuleRow = PlatMarketplacePayload['modules'][number]
export type PlatTenantModuleStateRow = Awaited<
  ReturnType<typeof listTenantModuleStatesServerFn>
>[number]

export function usePlatMarketplace() {
  return useQuery({
    queryKey: ['plat-marketplace'],
    queryFn: async () =>
      listMarketplaceModulesServerFn({ data: await platformPayload() }),
  })
}

export function usePlatTenantModuleStates(
  platModuleId: string | null,
  search: string,
) {
  return useQuery({
    queryKey: ['plat-marketplace-tenants', platModuleId, search],
    queryFn: async () =>
      listTenantModuleStatesServerFn({
        data: {
          ...(await platformPayload()),
          input: {
            platModuleId: platModuleId!,
            search: search.length > 0 ? search : undefined,
          },
        },
      }),
    enabled: Boolean(platModuleId),
    placeholderData: (previous) => previous,
  })
}

export function usePlatMarketplaceMutations() {
  const queryClient = useQueryClient()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['plat-marketplace'] })
    void queryClient.invalidateQueries({
      queryKey: ['plat-marketplace-tenants'],
    })
    void queryClient.invalidateQueries({ queryKey: ['plat-dashboard'] })
    // Tenant navs may have changed — refresh any cached nav trees.
    void queryClient.invalidateQueries({ queryKey: ['layout'] })
  }

  const updateModule = useMutation({
    mutationFn: async (input: {
      platModuleId: string
      status?: 'active' | 'beta' | 'coming_soon' | 'deprecated'
      tier?: 'standard' | 'premium'
      isMandatory?: boolean
      isGloballyEnabled?: boolean
      description?: string | null
      sortOrder?: number
    }) =>
      updateMarketplaceModuleServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const setTenantState = useMutation({
    mutationFn: async (input: {
      tenantId: string
      platModuleId: string
      state: 'enabled' | 'disabled' | 'trial'
      trialEndsAt?: Date | null
      scheduledEnableAt?: Date | null
      scheduledDisableAt?: Date | null
      note?: string | null
    }) =>
      setTenantModuleStateServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  return { updateModule, setTenantState }
}
