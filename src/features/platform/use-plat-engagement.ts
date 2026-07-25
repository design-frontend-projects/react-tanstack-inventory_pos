'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { platformPayload } from '#/features/platform/use-platform-base'
import type {
  CampaignUpsertInput,
  InquiryListInput,
  TicketCreateInput,
  TicketListInput,
} from '#/features/platform/platform-validation'
import {
  createSupportTicketServerFn,
  getSupportTicketDetailServerFn,
  listKbArticlesServerFn,
  listSupportTicketsServerFn,
  replyToSupportTicketServerFn,
  updateSupportTicketServerFn,
  upsertKbArticleServerFn,
} from '#/features/platform/support-server-functions'
import {
  convertInquiryServerFn,
  createInquiryServerFn,
  listInquiriesServerFn,
  updateInquiryServerFn,
} from '#/features/platform/inquiry-server-functions'
import {
  campaignActionServerFn,
  listCampaignDeliveriesServerFn,
  listCampaignsServerFn,
  listMyPlatformNotificationsServerFn,
  listNotificationTemplatesServerFn,
  markPlatformNotificationReadServerFn,
  upsertCampaignServerFn,
} from '#/features/platform/notification-server-functions'

// Query hooks for the engagement tier (support / inquiries / notifications).

export type PlatTicketRow = Awaited<
  ReturnType<typeof listSupportTicketsServerFn>
>['rows'][number]
export type PlatTicketDetail = Awaited<
  ReturnType<typeof getSupportTicketDetailServerFn>
>
export type PlatInquiryRow = Awaited<
  ReturnType<typeof listInquiriesServerFn>
>['rows'][number]
export type PlatCampaignRow = Awaited<
  ReturnType<typeof listCampaignsServerFn>
>[number]
export type PlatKbArticleRow = Awaited<
  ReturnType<typeof listKbArticlesServerFn>
>[number]

export function usePlatTickets(filters: TicketListInput) {
  return useQuery({
    queryKey: ['plat-tickets', filters],
    queryFn: async () =>
      listSupportTicketsServerFn({
        data: { ...(await platformPayload()), input: filters },
      }),
    placeholderData: (previous) => previous,
  })
}

export function usePlatTicketDetail(ticketId: string | null) {
  return useQuery({
    queryKey: ['plat-ticket', ticketId],
    queryFn: async () =>
      getSupportTicketDetailServerFn({
        data: { ...(await platformPayload()), input: { ticketId: ticketId! } },
      }),
    enabled: Boolean(ticketId),
  })
}

export function usePlatKbArticles() {
  return useQuery({
    queryKey: ['plat-kb-articles'],
    queryFn: async () =>
      listKbArticlesServerFn({ data: await platformPayload() }),
  })
}

export function usePlatSupportMutations() {
  const queryClient = useQueryClient()

  const invalidate = (ticketId?: string) => {
    void queryClient.invalidateQueries({ queryKey: ['plat-tickets'] })
    void queryClient.invalidateQueries({ queryKey: ['plat-dashboard'] })
    if (ticketId) {
      void queryClient.invalidateQueries({ queryKey: ['plat-ticket', ticketId] })
    }
  }

  const createTicket = useMutation({
    mutationFn: async (input: TicketCreateInput) =>
      createSupportTicketServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidate(detail.id),
  })

  const reply = useMutation({
    mutationFn: async (input: {
      ticketId: string
      body: string
      isInternal: boolean
    }) =>
      replyToSupportTicketServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidate(detail.id),
  })

  const updateTicket = useMutation({
    mutationFn: async (input: {
      ticketId: string
      status?:
        | 'open'
        | 'in_progress'
        | 'pending_customer'
        | 'escalated'
        | 'resolved'
        | 'closed'
      priority?: 'low' | 'medium' | 'high' | 'urgent'
      assignedPlatUserId?: string | null
      tags?: Array<string>
    }) =>
      updateSupportTicketServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: (detail) => invalidate(detail.id),
  })

  const upsertArticle = useMutation({
    mutationFn: async (input: {
      articleId?: string | null
      slug: string
      title: string
      body: string
      category?: string | null
      tags: Array<string>
      status: 'draft' | 'published' | 'archived'
    }) =>
      upsertKbArticleServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['plat-kb-articles'] })
    },
  })

  return { createTicket, reply, updateTicket, upsertArticle }
}

export function usePlatInquiries(filters: InquiryListInput) {
  return useQuery({
    queryKey: ['plat-inquiries', filters],
    queryFn: async () =>
      listInquiriesServerFn({
        data: { ...(await platformPayload()), input: filters },
      }),
    placeholderData: (previous) => previous,
  })
}

export function usePlatInquiryMutations() {
  const queryClient = useQueryClient()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['plat-inquiries'] })
    void queryClient.invalidateQueries({ queryKey: ['plat-tenants'] })
    void queryClient.invalidateQueries({ queryKey: ['plat-tickets'] })
  }

  const createInquiry = useMutation({
    mutationFn: async (input: {
      type:
        | 'sales'
        | 'demo'
        | 'support'
        | 'feature_request'
        | 'partnership'
        | 'contact'
        | 'reseller'
        | 'consultation'
      name: string
      email: string
      phone?: string | null
      company?: string | null
      country?: string | null
      subject?: string | null
      message: string
      source?: string | null
    }) =>
      createInquiryServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const updateInquiry = useMutation({
    mutationFn: async (input: {
      inquiryId: string
      status?:
        | 'new'
        | 'in_review'
        | 'qualified'
        | 'converted'
        | 'closed'
        | 'spam'
      assignedPlatUserId?: string | null
      notes?: string | null
    }) =>
      updateInquiryServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const convertInquiry = useMutation({
    mutationFn: async (input: {
      inquiryId: string
      target: 'tenant' | 'support_ticket'
    }) =>
      convertInquiryServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  return { createInquiry, updateInquiry, convertInquiry }
}

export function usePlatTemplates() {
  return useQuery({
    queryKey: ['plat-notification-templates'],
    queryFn: async () =>
      listNotificationTemplatesServerFn({ data: await platformPayload() }),
  })
}

export function usePlatCampaigns() {
  return useQuery({
    queryKey: ['plat-campaigns'],
    queryFn: async () =>
      listCampaignsServerFn({ data: await platformPayload() }),
  })
}

export function usePlatCampaignDeliveries(campaignId: string | null) {
  return useQuery({
    queryKey: ['plat-campaign-deliveries', campaignId],
    queryFn: async () =>
      listCampaignDeliveriesServerFn({
        data: {
          ...(await platformPayload()),
          input: { campaignId: campaignId! },
        },
      }),
    enabled: Boolean(campaignId),
  })
}

export function usePlatMyNotifications(enabled: boolean) {
  return useQuery({
    queryKey: ['plat-my-notifications'],
    queryFn: async () =>
      listMyPlatformNotificationsServerFn({ data: await platformPayload() }),
    enabled,
    refetchInterval: 60_000,
  })
}

export function usePlatNotificationMutations() {
  const queryClient = useQueryClient()

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['plat-campaigns'] })
    void queryClient.invalidateQueries({
      queryKey: ['plat-campaign-deliveries'],
    })
    void queryClient.invalidateQueries({ queryKey: ['plat-my-notifications'] })
  }

  const upsertCampaign = useMutation({
    mutationFn: async (input: CampaignUpsertInput) =>
      upsertCampaignServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const campaignAction = useMutation({
    mutationFn: async (input: {
      campaignId: string
      action: 'send' | 'cancel'
    }) =>
      campaignActionServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: invalidate,
  })

  const markRead = useMutation({
    mutationFn: async (input: { deliveryId: string }) =>
      markPlatformNotificationReadServerFn({
        data: { ...(await platformPayload()), input },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['plat-my-notifications'],
      })
    },
  })

  return { upsertCampaign, campaignAction, markRead }
}
