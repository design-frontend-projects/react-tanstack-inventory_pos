'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { usePreferencesStore } from '#/features/preferences/preferences-store'
import { requireAccessToken } from '#/features/restaurant/shared/access'
import {
  createDeliveryPartnerServerFn,
  createOrderRefundServerFn,
  createTerminalDeliveryServerFn,
  getFloorRevenueServerFn,
  getOrderForRefundServerFn,
  getOrderInvoiceServerFn,
  listDeliveryPartnersServerFn,
  listEffectiveTaxConfigsServerFn,
  markOrderPaperlessServerFn,
  openTerminalOrderServerFn,
  recordInvoicePrintServerFn,
  searchOrdersServerFn,
  updateDeliveryPartnerServerFn,
  updateOrderItemQuantityServerFn,
} from '#/features/restaurant/terminal/server-functions'
import type {
  DeliveryPartnerCreateInput,
  DeliveryPartnerUpdateInput,
  FloorRevenueInput,
  OrderItemQuantityInput,
  OrderRefundInput,
  OrderSearchInput,
  TerminalDeliveryCreateInput,
  TerminalOrderOpenInput,
} from '#/features/restaurant/terminal/validation'

// TanStack Query layer for the captain terminal. Same conventions as
// orders/use-orders.ts: tenant from the preferences store, token via
// requireAccessToken, query keys prefixed for realtime invalidation.

export function useOrderSearch(filters: OrderSearchInput, enabled = true) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-terminal-search', tenantId, filters],
    enabled: Boolean(tenantId) && enabled,
    queryFn: async () => {
      const accessToken = await requireAccessToken()
      return searchOrdersServerFn({
        data: { accessToken, tenantId: tenantId as string, input: filters },
      })
    },
  })
}

export function useOrderForRefund(orderId: string | null) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-order-refund', tenantId, orderId],
    enabled: Boolean(tenantId) && Boolean(orderId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()
      return getOrderForRefundServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          orderId: orderId as string,
        },
      })
    },
  })
}

export function useOrderInvoice(orderId: string | null, isReprint = false) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-order-invoice', tenantId, orderId, isReprint],
    enabled: Boolean(tenantId) && Boolean(orderId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()
      return getOrderInvoiceServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          input: { orderId: orderId as string, isReprint },
        },
      })
    },
  })
}

export function useEffectiveTaxConfigs(branchId: string | null) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-tax-configs-effective', tenantId, branchId],
    enabled: Boolean(tenantId) && Boolean(branchId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()
      return listEffectiveTaxConfigsServerFn({
        data: {
          accessToken,
          tenantId: tenantId as string,
          branchId: branchId as string,
        },
      })
    },
  })
}

export function useDeliveryPartners(branchId: string | null) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-delivery-partners', tenantId, branchId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      const accessToken = await requireAccessToken()
      return listDeliveryPartnersServerFn({
        data: { accessToken, tenantId: tenantId as string, branchId },
      })
    },
  })
}

export function useFloorRevenue(input: FloorRevenueInput, enabled = true) {
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  return useQuery({
    queryKey: ['res-floor-revenue', tenantId, input],
    enabled: Boolean(tenantId) && enabled,
    queryFn: async () => {
      const accessToken = await requireAccessToken()
      return getFloorRevenueServerFn({
        data: { accessToken, tenantId: tenantId as string, input },
      })
    },
  })
}

export function useTerminalMutations() {
  const queryClient = useQueryClient()
  const tenantId = usePreferencesStore((state) => state.activeTenantId)

  const invalidate = () => {
    for (const prefix of [
      'res-orders',
      'res-order',
      'res-terminal-search',
      'res-order-refund',
      'res-order-invoice',
      'res-kitchen-board',
      'res-floor-status',
      'res-deliveries',
      'res-delivery-partners',
    ]) {
      void queryClient.invalidateQueries({ queryKey: [prefix, tenantId] })
    }
  }

  async function payload() {
    if (!tenantId) {
      throw new Error('Select a workspace before taking orders.')
    }
    return { accessToken: await requireAccessToken(), tenantId }
  }

  const openOrder = useMutation({
    mutationFn: async (input: TerminalOrderOpenInput) =>
      openTerminalOrderServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const updateItemQuantity = useMutation({
    mutationFn: async (input: OrderItemQuantityInput) =>
      updateOrderItemQuantityServerFn({
        data: { ...(await payload()), input },
      }),
    onSuccess: invalidate,
  })

  const createRefund = useMutation({
    mutationFn: async (input: OrderRefundInput) =>
      createOrderRefundServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const markPaperless = useMutation({
    mutationFn: async (input: { orderId: string }) =>
      markOrderPaperlessServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const recordPrint = useMutation({
    mutationFn: async (input: { orderId: string }) =>
      recordInvoicePrintServerFn({ data: { ...(await payload()), input } }),
  })

  const createDelivery = useMutation({
    mutationFn: async (input: TerminalDeliveryCreateInput) =>
      createTerminalDeliveryServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const createPartner = useMutation({
    mutationFn: async (input: DeliveryPartnerCreateInput) =>
      createDeliveryPartnerServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  const updatePartner = useMutation({
    mutationFn: async (input: DeliveryPartnerUpdateInput) =>
      updateDeliveryPartnerServerFn({ data: { ...(await payload()), input } }),
    onSuccess: invalidate,
  })

  return {
    openOrder,
    updateItemQuantity,
    createRefund,
    markPaperless,
    recordPrint,
    createDelivery,
    createPartner,
    updatePartner,
  }
}
