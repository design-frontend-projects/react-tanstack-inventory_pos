'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { platformPayload } from '#/features/platform/use-platform-base'
import type {
  InvoiceCreateInput,
  SubscriptionActionInput,
  SubscriptionListInput,
} from '#/features/platform/platform-validation'
import {
  changeSubscriptionPlanServerFn,
  createSubscriptionInvoiceServerFn,
  extendSubscriptionServerFn,
  getPlatformSubscriptionDetailServerFn,
  invoiceActionServerFn,
  listPlatformSubscriptionsServerFn,
  recordInvoicePaymentServerFn,
  refundSubscriptionServerFn,
  subscriptionActionServerFn,
} from '#/features/platform/subscription-server-functions'

export type PlatSubscriptionRow = Awaited<
  ReturnType<typeof listPlatformSubscriptionsServerFn>
>['rows'][number]
export type PlatSubscriptionDetailPayload = Awaited<
  ReturnType<typeof getPlatformSubscriptionDetailServerFn>
>

export function usePlatSubscriptions(filters: SubscriptionListInput) {
  return useQuery({
    queryKey: ['plat-subscriptions', filters],
    queryFn: async () =>
      listPlatformSubscriptionsServerFn({
        data: { ...(await platformPayload()), input: filters },
      }),
    placeholderData: (previous) => previous,
  })
}

export function usePlatSubscriptionDetail(subscriptionId: string | null) {
  return useQuery({
    queryKey: ['plat-subscription', subscriptionId],
    queryFn: async () =>
      getPlatformSubscriptionDetailServerFn({
        data: {
          ...(await platformPayload()),
          input: { subscriptionId: subscriptionId! },
        },
      }),
    enabled: Boolean(subscriptionId),
  })
}

export function usePlatSubscriptionMutations() {
  const queryClient = useQueryClient()

  const invalidate = (subscriptionId?: string) => {
    void queryClient.invalidateQueries({ queryKey: ['plat-subscriptions'] })
    void queryClient.invalidateQueries({ queryKey: ['plat-dashboard'] })
    if (subscriptionId) {
      void queryClient.invalidateQueries({
        queryKey: ['plat-subscription', subscriptionId],
      })
    }
  }

  const applyAction = useMutation({
    mutationFn: async (input: SubscriptionActionInput) =>
      subscriptionActionServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidate(detail.id),
  })

  const changePlan = useMutation({
    mutationFn: async (input: {
      subscriptionId: string
      planId: string
      billingCycle?: 'monthly' | 'yearly' | null
    }) =>
      changeSubscriptionPlanServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidate(detail.id),
  })

  const extend = useMutation({
    mutationFn: async (input: {
      subscriptionId: string
      days: number
      notes?: string | null
    }) =>
      extendSubscriptionServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidate(detail.id),
  })

  const refund = useMutation({
    mutationFn: async (input: {
      subscriptionId: string
      amount: number | string
      reference?: string | null
      notes?: string | null
    }) =>
      refundSubscriptionServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidate(detail.id),
  })

  const createInvoice = useMutation({
    mutationFn: async (input: InvoiceCreateInput) =>
      createSubscriptionInvoiceServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidate(detail.id),
  })

  const invoiceAction = useMutation({
    mutationFn: async (input: {
      invoiceId: string
      action: 'issue' | 'void'
    }) =>
      invoiceActionServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (invoice) => invalidate(invoice.subscriptionId ?? undefined),
  })

  const recordPayment = useMutation({
    mutationFn: async (input: {
      invoiceId: string
      amount: number | string
      method: 'manual' | 'bank_transfer' | 'card' | 'cash' | 'other'
      reference?: string | null
      notes?: string | null
    }) =>
      recordInvoicePaymentServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (invoice) => invalidate(invoice.subscriptionId ?? undefined),
  })

  return {
    applyAction,
    changePlan,
    extend,
    refund,
    createInvoice,
    invoiceAction,
    recordPayment,
  }
}
