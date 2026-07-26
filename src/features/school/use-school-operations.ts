'use client'

import {
  SCHOOL_KEYS,
  useSchoolMutation,
  useSchoolQuery,
} from '#/features/school/use-school-query'
import {
  addFeeStructureLineServerFn,
  applyLateFeesServerFn,
  assignAssetServerFn,
  createAnnouncementServerFn,
  deleteAnnouncementServerFn,
  getAnnouncementServerFn,
  listAnnouncementsServerFn,
  publishAnnouncementServerFn,
  updateAnnouncementServerFn,
  assignTransportServerFn,
  cancelInvoiceServerFn,
  collectPaymentServerFn,
  confirmStockIssueServerFn,
  createBookServerFn,
  createBusServerFn,
  createCampaignServerFn,
  createDisciplineRecordServerFn,
  createDiscountRuleServerFn,
  createFeeCategoryServerFn,
  createFeeStructureServerFn,
  createHealthNoteServerFn,
  createNotificationRuleServerFn,
  createPenaltyRuleServerFn,
  createPurchaseRequestServerFn,
  createRouteServerFn,
  createScholarshipServerFn,
  createStockIssueServerFn,
  createStopServerFn,
  createTemplateServerFn,
  createTicketServerFn,
  decideRefundServerFn,
  decideScholarshipServerFn,
  deleteDiscountRuleServerFn,
  deleteFeeCategoryServerFn,
  deleteFeeStructureLineServerFn,
  deleteNotificationRuleServerFn,
  deletePenaltyRuleServerFn,
  deleteRouteServerFn,
  deleteStockIssueServerFn,
  deleteStopServerFn,
  deleteTemplateServerFn,
  endTransportAssignmentServerFn,
  generateInvoiceBatchServerFn,
  generateInvoiceServerFn,
  getAcademicAnalyticsServerFn,
  getAdmissionsAnalyticsServerFn,
  getAgingReportServerFn,
  getAssetSummaryServerFn,
  getAttendanceReportServerFn,
  getBehaviorSummaryServerFn,
  getCommunicationAnalyticsServerFn,
  getFeeDashboardServerFn,
  getInvoiceServerFn,
  getLibrarySummaryServerFn,
  getProgressionReportServerFn,
  getSchoolDashboardServerFn,
  getServicesAnalyticsServerFn,
  getStockIssueServerFn,
  getTicketSummaryServerFn,
  getTransportSummaryServerFn,
  getUsageReportServerFn,
  issueBookServerFn,
  listAssetsServerFn,
  listBooksServerFn,
  listBusesServerFn,
  listCampaignsServerFn,
  listDisciplineRecordsServerFn,
  listDiscountRulesServerFn,
  listFeeCategoriesServerFn,
  listFeeStructuresServerFn,
  listHealthNotesServerFn,
  listInvoicesServerFn,
  listItemUsageServerFn,
  listLibraryIssuesServerFn,
  listMessagesServerFn,
  listNotificationRulesServerFn,
  listPaymentsServerFn,
  listPenaltyRulesServerFn,
  listPurchaseRequestsServerFn,
  listRefundsServerFn,
  listRoutesServerFn,
  listScholarshipsServerFn,
  listStockIssuesServerFn,
  listTemplatesServerFn,
  listTicketsServerFn,
  listTransportAssignmentsServerFn,
  notifyDisciplineParentServerFn,
  notifyHealthParentServerFn,
  processRefundServerFn,
  recordItemUsageServerFn,
  requestRefundServerFn,
  returnAssetServerFn,
  returnBookServerFn,
  sendMessagesServerFn,
  updateBookServerFn,
  updateBusServerFn,
  updateCampaignServerFn,
  updateDisciplineRecordServerFn,
  updateDiscountRuleServerFn,
  updateFeeCategoryServerFn,
  updateFeeStructureLineServerFn,
  updateFeeStructureServerFn,
  updateHealthNoteServerFn,
  updateNotificationRuleServerFn,
  updatePenaltyRuleServerFn,
  updatePurchaseRequestServerFn,
  updateRouteServerFn,
  updateStopServerFn,
  updateTemplateServerFn,
  updateTicketServerFn,
  voidPaymentServerFn,
} from '#/features/school/operations-server-functions'

// Query + mutation hooks for school finance, inventory, communication, the
// optional student-service extensions, and the reporting dashboards.

// --- Finance ----------------------------------------------------------------

export function useFeeCategories(includeInactive = false) {
  return useSchoolQuery(
    [SCHOOL_KEYS.feeCategories],
    listFeeCategoriesServerFn,
    {
      includeInactive,
    },
  )
}

export function useFeeStructures(
  filters: {
    academicYearId?: string
    gradeLevelId?: string
    campusId?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.feeStructures],
    listFeeStructuresServerFn,
    filters,
  )
}

export function useDiscountRules(includeInactive = false) {
  return useSchoolQuery([SCHOOL_KEYS.discounts], listDiscountRulesServerFn, {
    includeInactive,
  })
}

export function usePenaltyRules(includeInactive = false) {
  return useSchoolQuery([SCHOOL_KEYS.penalties], listPenaltyRulesServerFn, {
    includeInactive,
  })
}

export function useScholarships(
  filters: {
    studentId?: string
    statusCode?: string
    academicYearId?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.scholarships],
    listScholarshipsServerFn,
    filters,
  )
}

export function useSchoolInvoices(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.invoices], listInvoicesServerFn, {
    filters,
    ...page,
  })
}

export function useSchoolInvoice(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.invoices, 'detail'],
    getInvoiceServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function useSchoolPayments(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.payments], listPaymentsServerFn, {
    filters,
    ...page,
  })
}

export function useSchoolRefunds(
  filters: {
    studentId?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.refunds], listRefundsServerFn, filters)
}

export function useFeeDashboard(academicYearId?: string) {
  return useSchoolQuery(
    [SCHOOL_KEYS.financeDashboard],
    getFeeDashboardServerFn,
    academicYearId ? { academicYearId } : undefined,
  )
}

export function useAgingReport(asOf?: Date) {
  return useSchoolQuery(
    [SCHOOL_KEYS.financeDashboard, 'aging'],
    getAgingReportServerFn,
    asOf ? { asOf } : undefined,
  )
}

const FINANCE_KEYS = [
  SCHOOL_KEYS.feeCategories,
  SCHOOL_KEYS.feeStructures,
  SCHOOL_KEYS.discounts,
  SCHOOL_KEYS.penalties,
  SCHOOL_KEYS.scholarships,
  SCHOOL_KEYS.invoices,
  SCHOOL_KEYS.payments,
  SCHOOL_KEYS.refunds,
  SCHOOL_KEYS.financeDashboard,
  SCHOOL_KEYS.dashboard,
] as const

export function useSchoolFinanceMutations() {
  return {
    createFeeCategory: useSchoolMutation(createFeeCategoryServerFn, [
      ...FINANCE_KEYS,
    ]),
    updateFeeCategory: useSchoolMutation(updateFeeCategoryServerFn, [
      ...FINANCE_KEYS,
    ]),
    deleteFeeCategory: useSchoolMutation(deleteFeeCategoryServerFn, [
      ...FINANCE_KEYS,
    ]),

    createFeeStructure: useSchoolMutation(createFeeStructureServerFn, [
      ...FINANCE_KEYS,
    ]),
    updateFeeStructure: useSchoolMutation(updateFeeStructureServerFn, [
      ...FINANCE_KEYS,
    ]),
    addStructureLine: useSchoolMutation(addFeeStructureLineServerFn, [
      ...FINANCE_KEYS,
    ]),
    updateStructureLine: useSchoolMutation(updateFeeStructureLineServerFn, [
      ...FINANCE_KEYS,
    ]),
    deleteStructureLine: useSchoolMutation(deleteFeeStructureLineServerFn, [
      ...FINANCE_KEYS,
    ]),

    createDiscountRule: useSchoolMutation(createDiscountRuleServerFn, [
      ...FINANCE_KEYS,
    ]),
    updateDiscountRule: useSchoolMutation(updateDiscountRuleServerFn, [
      ...FINANCE_KEYS,
    ]),
    deleteDiscountRule: useSchoolMutation(deleteDiscountRuleServerFn, [
      ...FINANCE_KEYS,
    ]),

    createPenaltyRule: useSchoolMutation(createPenaltyRuleServerFn, [
      ...FINANCE_KEYS,
    ]),
    updatePenaltyRule: useSchoolMutation(updatePenaltyRuleServerFn, [
      ...FINANCE_KEYS,
    ]),
    deletePenaltyRule: useSchoolMutation(deletePenaltyRuleServerFn, [
      ...FINANCE_KEYS,
    ]),

    createScholarship: useSchoolMutation(createScholarshipServerFn, [
      ...FINANCE_KEYS,
    ]),
    decideScholarship: useSchoolMutation(decideScholarshipServerFn, [
      ...FINANCE_KEYS,
    ]),

    generateInvoice: useSchoolMutation(generateInvoiceServerFn, [
      ...FINANCE_KEYS,
    ]),
    generateInvoiceBatch: useSchoolMutation(generateInvoiceBatchServerFn, [
      ...FINANCE_KEYS,
    ]),
    cancelInvoice: useSchoolMutation(cancelInvoiceServerFn, [...FINANCE_KEYS]),
    collectPayment: useSchoolMutation(collectPaymentServerFn, [
      ...FINANCE_KEYS,
    ]),
    voidPayment: useSchoolMutation(voidPaymentServerFn, [...FINANCE_KEYS]),

    requestRefund: useSchoolMutation(requestRefundServerFn, [...FINANCE_KEYS]),
    decideRefund: useSchoolMutation(decideRefundServerFn, [...FINANCE_KEYS]),
    processRefund: useSchoolMutation(processRefundServerFn, [...FINANCE_KEYS]),

    applyLateFees: useSchoolMutation(applyLateFeesServerFn, [...FINANCE_KEYS]),
  }
}

// --- Inventory --------------------------------------------------------------

export function useStockIssues(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.stockIssues], listStockIssuesServerFn, {
    ...filters,
    ...page,
  })
}

export function useStockIssue(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.stockIssues, 'detail'],
    getStockIssueServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function useItemUsage(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.itemUsage], listItemUsageServerFn, {
    ...filters,
    ...page,
  })
}

export function useUsageReport(range: { from?: Date; to?: Date } = {}) {
  return useSchoolQuery(
    [SCHOOL_KEYS.itemUsage, 'report'],
    getUsageReportServerFn,
    range,
  )
}

export function useSchoolAssets(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.assets], listAssetsServerFn, {
    ...filters,
    ...page,
  })
}

export function useAssetSummary() {
  return useSchoolQuery(
    [SCHOOL_KEYS.assets, 'summary'],
    getAssetSummaryServerFn,
  )
}

export function usePurchaseRequests(
  filters: {
    statusCode?: string
    campusId?: string
    academicYearId?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.purchaseRequests],
    listPurchaseRequestsServerFn,
    filters,
  )
}

const INVENTORY_KEYS = [
  SCHOOL_KEYS.stockIssues,
  SCHOOL_KEYS.itemUsage,
  SCHOOL_KEYS.assets,
  SCHOOL_KEYS.purchaseRequests,
] as const

export function useSchoolInventoryMutations() {
  return {
    createIssue: useSchoolMutation(createStockIssueServerFn, [
      ...INVENTORY_KEYS,
    ]),
    confirmIssue: useSchoolMutation(confirmStockIssueServerFn, [
      ...INVENTORY_KEYS,
    ]),
    deleteIssue: useSchoolMutation(deleteStockIssueServerFn, [
      ...INVENTORY_KEYS,
    ]),
    recordUsage: useSchoolMutation(recordItemUsageServerFn, [
      ...INVENTORY_KEYS,
    ]),
    assignAsset: useSchoolMutation(assignAssetServerFn, [...INVENTORY_KEYS]),
    returnAsset: useSchoolMutation(returnAssetServerFn, [...INVENTORY_KEYS]),
    createPurchaseRequest: useSchoolMutation(createPurchaseRequestServerFn, [
      ...INVENTORY_KEYS,
    ]),
    updatePurchaseRequest: useSchoolMutation(updatePurchaseRequestServerFn, [
      ...INVENTORY_KEYS,
    ]),
  }
}

// --- Communication ----------------------------------------------------------

export function useMessageTemplates(
  filters: {
    categoryCode?: string
    channelCode?: string
    languageCode?: string
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.templates], listTemplatesServerFn, filters)
}

export function useParentMessages(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.messages], listMessagesServerFn, {
    ...filters,
    ...page,
  })
}

export function useCommunicationAnalytics(
  range: { from?: Date; to?: Date } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.messages, 'analytics'],
    getCommunicationAnalyticsServerFn,
    range,
  )
}

export function useSchoolAnnouncements(
  filters: {
    statusCode?: string
    categoryCode?: string
    audienceCode?: string
    isPinned?: boolean
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.announcements],
    listAnnouncementsServerFn,
    {
      filters,
      ...page,
    },
  )
}

export function useSchoolAnnouncement(id: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.announcements, 'detail'],
    getAnnouncementServerFn,
    id ? { id } : undefined,
    { enabled: Boolean(id) },
  )
}

export function useSchoolCampaigns(
  filters: { statusCode?: string; campaignType?: string } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.campaigns], listCampaignsServerFn, filters)
}

export function useSchoolTickets(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.tickets], listTicketsServerFn, {
    ...filters,
    ...page,
  })
}

export function useTicketSummary() {
  return useSchoolQuery(
    [SCHOOL_KEYS.tickets, 'summary'],
    getTicketSummaryServerFn,
  )
}

export function useNotificationRules(
  filters: { triggerCode?: string; isActive?: boolean } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.notificationRules],
    listNotificationRulesServerFn,
    filters,
  )
}

const COMMS_KEYS = [
  SCHOOL_KEYS.templates,
  SCHOOL_KEYS.announcements,
  SCHOOL_KEYS.messages,
  SCHOOL_KEYS.campaigns,
  SCHOOL_KEYS.tickets,
  SCHOOL_KEYS.notificationRules,
] as const

export function useSchoolCommunicationMutations() {
  return {
    createTemplate: useSchoolMutation(createTemplateServerFn, [...COMMS_KEYS]),
    createAnnouncement: useSchoolMutation(createAnnouncementServerFn, [
      ...COMMS_KEYS,
    ]),
    updateAnnouncement: useSchoolMutation(updateAnnouncementServerFn, [
      ...COMMS_KEYS,
    ]),
    deleteAnnouncement: useSchoolMutation(deleteAnnouncementServerFn, [
      ...COMMS_KEYS,
    ]),
    publishAnnouncement: useSchoolMutation(publishAnnouncementServerFn, [
      ...COMMS_KEYS,
    ]),
    updateTemplate: useSchoolMutation(updateTemplateServerFn, [...COMMS_KEYS]),
    deleteTemplate: useSchoolMutation(deleteTemplateServerFn, [...COMMS_KEYS]),
    sendMessages: useSchoolMutation(sendMessagesServerFn, [...COMMS_KEYS]),
    createCampaign: useSchoolMutation(createCampaignServerFn, [...COMMS_KEYS]),
    updateCampaign: useSchoolMutation(updateCampaignServerFn, [...COMMS_KEYS]),
    createTicket: useSchoolMutation(createTicketServerFn, [...COMMS_KEYS]),
    updateTicket: useSchoolMutation(updateTicketServerFn, [...COMMS_KEYS]),
    createRule: useSchoolMutation(createNotificationRuleServerFn, [
      ...COMMS_KEYS,
    ]),
    updateRule: useSchoolMutation(updateNotificationRuleServerFn, [
      ...COMMS_KEYS,
    ]),
    deleteRule: useSchoolMutation(deleteNotificationRuleServerFn, [
      ...COMMS_KEYS,
    ]),
  }
}

// --- Optional services ------------------------------------------------------

export function useTransportRoutes(
  filters: { campusId?: string; includeInactive?: boolean } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.routes], listRoutesServerFn, filters)
}

export function useBuses(
  filters: {
    routeId?: string
    statusCode?: string
    includeInactive?: boolean
  } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.buses], listBusesServerFn, filters)
}

export function useTransportAssignments(
  filters: {
    routeId?: string
    studentId?: string
    busId?: string
    statusCode?: string
  } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.transportAssignments],
    listTransportAssignmentsServerFn,
    filters,
  )
}

export function useTransportSummary() {
  return useSchoolQuery(
    [SCHOOL_KEYS.routes, 'summary'],
    getTransportSummaryServerFn,
  )
}

export function useLibraryBooks(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.books], listBooksServerFn, {
    ...filters,
    ...page,
  })
}

export function useLibraryIssues(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.libraryIssues],
    listLibraryIssuesServerFn,
    {
      ...filters,
      ...page,
    },
  )
}

export function useLibrarySummary() {
  return useSchoolQuery(
    [SCHOOL_KEYS.books, 'summary'],
    getLibrarySummaryServerFn,
  )
}

export function useHealthNotes(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery([SCHOOL_KEYS.health], listHealthNotesServerFn, {
    ...filters,
    ...page,
  })
}

export function useDisciplineRecords(
  filters: Record<string, unknown> = {},
  page: { skip?: number; take?: number } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.discipline],
    listDisciplineRecordsServerFn,
    {
      ...filters,
      ...page,
    },
  )
}

export function useBehaviorSummary(studentId: string | null) {
  return useSchoolQuery(
    [SCHOOL_KEYS.discipline, 'behaviour'],
    getBehaviorSummaryServerFn,
    studentId ? { studentId } : undefined,
    { enabled: Boolean(studentId) },
  )
}

export function useServicesAnalytics(range: { from?: Date; to?: Date } = {}) {
  return useSchoolQuery(
    [SCHOOL_KEYS.discipline, 'analytics'],
    getServicesAnalyticsServerFn,
    range,
  )
}

export function useSchoolServicesMutations() {
  const transportKeys = [
    SCHOOL_KEYS.routes,
    SCHOOL_KEYS.buses,
    SCHOOL_KEYS.transportAssignments,
  ] as const
  const libraryKeys = [SCHOOL_KEYS.books, SCHOOL_KEYS.libraryIssues] as const

  return {
    createRoute: useSchoolMutation(createRouteServerFn, [...transportKeys]),
    updateRoute: useSchoolMutation(updateRouteServerFn, [...transportKeys]),
    deleteRoute: useSchoolMutation(deleteRouteServerFn, [...transportKeys]),
    createStop: useSchoolMutation(createStopServerFn, [...transportKeys]),
    updateStop: useSchoolMutation(updateStopServerFn, [...transportKeys]),
    deleteStop: useSchoolMutation(deleteStopServerFn, [...transportKeys]),
    createBus: useSchoolMutation(createBusServerFn, [...transportKeys]),
    updateBus: useSchoolMutation(updateBusServerFn, [...transportKeys]),
    assignTransport: useSchoolMutation(assignTransportServerFn, [
      ...transportKeys,
      SCHOOL_KEYS.students,
    ]),
    endTransport: useSchoolMutation(endTransportAssignmentServerFn, [
      ...transportKeys,
    ]),

    createBook: useSchoolMutation(createBookServerFn, [...libraryKeys]),
    updateBook: useSchoolMutation(updateBookServerFn, [...libraryKeys]),
    issueBook: useSchoolMutation(issueBookServerFn, [...libraryKeys]),
    returnBook: useSchoolMutation(returnBookServerFn, [...libraryKeys]),

    createHealthNote: useSchoolMutation(createHealthNoteServerFn, [
      SCHOOL_KEYS.health,
    ]),
    updateHealthNote: useSchoolMutation(updateHealthNoteServerFn, [
      SCHOOL_KEYS.health,
    ]),
    notifyHealthParent: useSchoolMutation(notifyHealthParentServerFn, [
      SCHOOL_KEYS.health,
    ]),

    createDisciplineRecord: useSchoolMutation(createDisciplineRecordServerFn, [
      SCHOOL_KEYS.discipline,
    ]),
    updateDisciplineRecord: useSchoolMutation(updateDisciplineRecordServerFn, [
      SCHOOL_KEYS.discipline,
    ]),
    notifyDisciplineParent: useSchoolMutation(notifyDisciplineParentServerFn, [
      SCHOOL_KEYS.discipline,
    ]),
  }
}

// --- Reports ----------------------------------------------------------------

export function useSchoolDashboard(academicYearId?: string) {
  return useSchoolQuery(
    [SCHOOL_KEYS.dashboard],
    getSchoolDashboardServerFn,
    academicYearId ? { academicYearId } : undefined,
  )
}

export function useAdmissionsAnalytics(academicYearId?: string) {
  return useSchoolQuery(
    [SCHOOL_KEYS.reports, 'admissions'],
    getAdmissionsAnalyticsServerFn,
    academicYearId ? { academicYearId } : undefined,
  )
}

export function useAcademicAnalytics(academicYearId?: string) {
  return useSchoolQuery(
    [SCHOOL_KEYS.reports, 'academics'],
    getAcademicAnalyticsServerFn,
    academicYearId ? { academicYearId } : undefined,
  )
}

export function useSchoolAttendanceReport(
  range: { from?: Date; to?: Date } = {},
) {
  return useSchoolQuery(
    [SCHOOL_KEYS.reports, 'attendance'],
    getAttendanceReportServerFn,
    range,
  )
}

export function useProgressionReport(academicYearId?: string) {
  return useSchoolQuery(
    [SCHOOL_KEYS.reports, 'progression'],
    getProgressionReportServerFn,
    academicYearId ? { academicYearId } : undefined,
  )
}
