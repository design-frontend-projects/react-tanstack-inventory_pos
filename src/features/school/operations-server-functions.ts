import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'
import * as commsService from '#/server/school/communication-service'
import * as financeService from '#/server/school/finance-service'
import * as inventoryService from '#/server/school/inventory-service'
import * as reportsService from '#/server/school/reports-service'
import * as servicesService from '#/server/school/services-service'
import {
  resolveSchoolContext,
  schoolBase,
  schoolWithId,
} from '#/features/school/server-context'
import {
  announcementFiltersSchema,
  announcementSchema,
  assetAssignmentSchema,
  assetReturnSchema,
  busSchema,
  campaignSchema,
  collectPaymentSchema,
  discountRuleSchema,
  disciplineRecordSchema,
  feeCategorySchema,
  feeStructureLineSchema,
  feeStructureSchema,
  generateInvoiceBatchSchema,
  generateInvoiceSchema,
  healthNoteSchema,
  invoiceFiltersSchema,
  issueBookSchema,
  itemUsageSchema,
  libraryBookSchema,
  messageTemplateSchema,
  notificationRuleSchema,
  paymentFiltersSchema,
  penaltyRuleSchema,
  purchaseRequestSchema,
  reasonSchema,
  refundRequestSchema,
  returnBookSchema,
  scholarshipSchema,
  sendMessageSchema,
  stockIssueSchema,
  ticketSchema,
  ticketUpdateSchema,
  transportAssignmentSchema,
  transportRouteSchema,
  transportStopSchema,
} from '#/features/school/operations-validation'
import { decisionSchema } from '#/features/school/people-validation'
import { paginationSchema } from '#/features/school/validation'

// Server functions for school finance, inventory, communication, the optional
// student-service extensions, and the reporting dashboards.

const FINANCE_VIEW = 'school.finance.view'
const FINANCE_MANAGE = 'school.finance.manage'
const INVENTORY_VIEW = 'school.inventory.view'
const INVENTORY_MANAGE = 'school.inventory.manage'
const CRM_VIEW = 'school.crm.view'
const CRM_SEND = 'school.crm.send'
const TRANSPORT = 'school.transport.manage'
const LIBRARY = 'school.library.manage'
const HEALTH = 'school.health.manage'
const DISCIPLINE = 'school.discipline.manage'
const REPORTS_VIEW = 'school.reports.view'

const page = paginationSchema.shape
const includeInactive = { includeInactive: z.boolean().optional() }

// --- Fee setup --------------------------------------------------------------

export const listFeeCategoriesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend(includeInactive))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.listFeeCategories(context, data.tenantId, {
      includeInactive: data.includeInactive,
    })
  })

export const createFeeCategoryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: feeCategorySchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.createFeeCategory(context, data.tenantId, data.input)
  })

export const updateFeeCategoryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: feeCategorySchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.updateFeeCategory(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteFeeCategoryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.deleteFeeCategory(context, data.tenantId, data.id)
  })

export const listFeeStructuresServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      academicYearId: z.string().uuid().optional(),
      gradeLevelId: z.string().uuid().optional(),
      campusId: z.string().uuid().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.listFeeStructures(context, data.tenantId, {
      academicYearId: data.academicYearId,
      gradeLevelId: data.gradeLevelId,
      campusId: data.campusId,
    })
  })

export const createFeeStructureServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: feeStructureSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.createFeeStructure(context, data.tenantId, data.input)
  })

export const updateFeeStructureServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: feeStructureSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.updateFeeStructure(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const addFeeStructureLineServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: feeStructureLineSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.addFeeStructureLine(
      context,
      data.tenantId,
      data.input,
    )
  })

export const updateFeeStructureLineServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({ input: feeStructureLineSchema.partial() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.updateFeeStructureLine(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteFeeStructureLineServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.deleteFeeStructureLine(
      context,
      data.tenantId,
      data.id,
    )
  })

export const listDiscountRulesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend(includeInactive))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.listDiscountRules(context, data.tenantId, {
      includeInactive: data.includeInactive,
    })
  })

export const createDiscountRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: discountRuleSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.createDiscountRule(context, data.tenantId, data.input)
  })

export const updateDiscountRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: discountRuleSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.updateDiscountRule(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteDiscountRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.deleteDiscountRule(context, data.tenantId, data.id)
  })

export const listPenaltyRulesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend(includeInactive))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.listPenaltyRules(context, data.tenantId, {
      includeInactive: data.includeInactive,
    })
  })

export const createPenaltyRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: penaltyRuleSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.createPenaltyRule(context, data.tenantId, data.input)
  })

export const updatePenaltyRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: penaltyRuleSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.updatePenaltyRule(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deletePenaltyRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.deletePenaltyRule(context, data.tenantId, data.id)
  })

export const listScholarshipsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      studentId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
      academicYearId: z.string().uuid().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.listScholarships(context, data.tenantId, {
      studentId: data.studentId,
      statusCode: data.statusCode,
      academicYearId: data.academicYearId,
    })
  })

export const createScholarshipServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: scholarshipSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.createScholarship(context, data.tenantId, data.input)
  })

export const decideScholarshipServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: decisionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.decideScholarship(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

// --- Billing ----------------------------------------------------------------

export const generateInvoiceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: generateInvoiceSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.generateInvoice(context, data.tenantId, data.input)
  })

export const generateInvoiceBatchServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: generateInvoiceBatchSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.generateInvoiceBatch(
      context,
      data.tenantId,
      data.input,
    )
  })

export const listInvoicesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: invoiceFiltersSchema.optional(), ...page }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.listInvoices(
      context,
      data.tenantId,
      data.filters ?? {},
      { skip: data.skip, take: data.take },
    )
  })

export const getInvoiceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.getInvoice(context, data.tenantId, data.id)
  })

export const cancelInvoiceServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: reasonSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.cancelInvoice(
      context,
      data.tenantId,
      data.id,
      data.input.reason,
    )
  })

export const collectPaymentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: collectPaymentSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.collectPayment(context, data.tenantId, data.input)
  })

export const listPaymentsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ filters: paymentFiltersSchema.optional(), ...page }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.listPayments(
      context,
      data.tenantId,
      data.filters ?? {},
      { skip: data.skip, take: data.take },
    )
  })

export const voidPaymentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: reasonSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.voidPayment(
      context,
      data.tenantId,
      data.id,
      data.input.reason,
    )
  })

export const listRefundsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      studentId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.listRefunds(context, data.tenantId, {
      studentId: data.studentId,
      statusCode: data.statusCode,
      from: data.from,
      to: data.to,
    })
  })

export const requestRefundServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: refundRequestSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.requestRefund(context, data.tenantId, data.input)
  })

export const decideRefundServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: decisionSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.decideRefund(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const processRefundServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.processRefund(context, data.tenantId, data.id)
  })

export const applyLateFeesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ asOf: z.coerce.date().optional() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_MANAGE)
    return financeService.applyLateFees(context, data.tenantId, data.asOf)
  })

export const getFeeDashboardServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ academicYearId: z.string().uuid().optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.getFeeDashboard(context, data.tenantId, {
      academicYearId: data.academicYearId,
    })
  })

export const getAgingReportServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ asOf: z.coerce.date().optional() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, FINANCE_VIEW)
    return financeService.getAgingReport(context, data.tenantId, data.asOf)
  })

// --- Inventory --------------------------------------------------------------

export const listStockIssuesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      studentId: z.string().uuid().optional(),
      staffProfileId: z.string().uuid().optional(),
      sectionId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
      recipientType: z.string().trim().max(32).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      search: z.string().trim().max(120).optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_VIEW)
    return inventoryService.listStockIssues(
      context,
      data.tenantId,
      {
        studentId: data.studentId,
        staffProfileId: data.staffProfileId,
        sectionId: data.sectionId,
        statusCode: data.statusCode,
        recipientType: data.recipientType,
        from: data.from,
        to: data.to,
        search: data.search,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const getStockIssueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_VIEW)
    return inventoryService.getStockIssue(context, data.tenantId, data.id)
  })

export const createStockIssueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: stockIssueSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_MANAGE)
    return inventoryService.createStockIssue(context, data.tenantId, data.input)
  })

export const confirmStockIssueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_MANAGE)
    return inventoryService.confirmStockIssue(context, data.tenantId, data.id)
  })

export const deleteStockIssueServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_MANAGE)
    return inventoryService.deleteStockIssue(context, data.tenantId, data.id)
  })

export const listItemUsageServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      productId: z.string().uuid().optional(),
      studentId: z.string().uuid().optional(),
      sectionId: z.string().uuid().optional(),
      isDamaged: z.boolean().optional(),
      isLost: z.boolean().optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_VIEW)
    return inventoryService.listItemUsage(
      context,
      data.tenantId,
      {
        productId: data.productId,
        studentId: data.studentId,
        sectionId: data.sectionId,
        isDamaged: data.isDamaged,
        isLost: data.isLost,
        from: data.from,
        to: data.to,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const recordItemUsageServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: itemUsageSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_MANAGE)
    return inventoryService.recordItemUsage(context, data.tenantId, data.input)
  })

export const getUsageReportServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_VIEW)
    return inventoryService.getUsageReport(context, data.tenantId, {
      from: data.from,
      to: data.to,
    })
  })

export const listAssetsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      statusCode: z.string().trim().max(32).optional(),
      campusId: z.string().uuid().optional(),
      roomId: z.string().uuid().optional(),
      staffProfileId: z.string().uuid().optional(),
      studentId: z.string().uuid().optional(),
      isDamaged: z.boolean().optional(),
      isLost: z.boolean().optional(),
      search: z.string().trim().max(120).optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_VIEW)
    return inventoryService.listAssets(
      context,
      data.tenantId,
      {
        statusCode: data.statusCode,
        campusId: data.campusId,
        roomId: data.roomId,
        staffProfileId: data.staffProfileId,
        studentId: data.studentId,
        isDamaged: data.isDamaged,
        isLost: data.isLost,
        search: data.search,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const assignAssetServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: assetAssignmentSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_MANAGE)
    return inventoryService.assignAsset(context, data.tenantId, data.input)
  })

export const returnAssetServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: assetReturnSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_MANAGE)
    return inventoryService.returnAsset(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const getAssetSummaryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_VIEW)
    return inventoryService.getAssetSummary(context, data.tenantId)
  })

export const listPurchaseRequestsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      statusCode: z.string().trim().max(32).optional(),
      campusId: z.string().uuid().optional(),
      academicYearId: z.string().uuid().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_VIEW)
    return inventoryService.listPurchaseRequests(context, data.tenantId, {
      statusCode: data.statusCode,
      campusId: data.campusId,
      academicYearId: data.academicYearId,
    })
  })

export const createPurchaseRequestServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: purchaseRequestSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_MANAGE)
    return inventoryService.createPurchaseRequest(
      context,
      data.tenantId,
      data.input,
    )
  })

export const updatePurchaseRequestServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({ input: purchaseRequestSchema.partial() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, INVENTORY_MANAGE)
    return inventoryService.updatePurchaseRequest(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

// --- Communication ----------------------------------------------------------

export const listTemplatesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      categoryCode: z.string().trim().max(32).optional(),
      channelCode: z.string().trim().max(32).optional(),
      languageCode: z.string().trim().max(8).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.listTemplates(context, data.tenantId, {
      categoryCode: data.categoryCode,
      channelCode: data.channelCode,
      languageCode: data.languageCode,
    })
  })

export const createTemplateServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: messageTemplateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.createTemplate(context, data.tenantId, data.input)
  })

export const updateTemplateServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({ input: messageTemplateSchema.partial() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.updateTemplate(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteTemplateServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.deleteTemplate(context, data.tenantId, data.id)
  })

export const listMessagesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      guardianId: z.string().uuid().optional(),
      studentId: z.string().uuid().optional(),
      sectionId: z.string().uuid().optional(),
      channelCode: z.string().trim().max(32).optional(),
      statusCode: z.string().trim().max(32).optional(),
      messageType: z.string().trim().max(32).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      search: z.string().trim().max(120).optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.listMessages(
      context,
      data.tenantId,
      {
        guardianId: data.guardianId,
        studentId: data.studentId,
        sectionId: data.sectionId,
        channelCode: data.channelCode,
        statusCode: data.statusCode,
        messageType: data.messageType,
        from: data.from,
        to: data.to,
        search: data.search,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const sendMessagesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: sendMessageSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.sendMessages(context, data.tenantId, data.input)
  })

export const getCommunicationAnalyticsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(
    schoolBase.extend({
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.getCommunicationAnalytics(context, data.tenantId, {
      from: data.from,
      to: data.to,
    })
  })

// --- Announcements ----------------------------------------------------------

export const listAnnouncementsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      filters: announcementFiltersSchema.optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.listAnnouncements(
      context,
      data.tenantId,
      data.filters ?? {},
      { skip: data.skip, take: data.take },
    )
  })

export const getAnnouncementServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.getAnnouncement(context, data.tenantId, data.id)
  })

export const createAnnouncementServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: announcementSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.createAnnouncement(context, data.tenantId, data.input)
  })

export const updateAnnouncementServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: announcementSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.updateAnnouncement(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteAnnouncementServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.deleteAnnouncement(context, data.tenantId, data.id)
  })

export const publishAnnouncementServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.publishAnnouncement(context, data.tenantId, data.id)
  })

// --- Campaigns --------------------------------------------------------------

export const listCampaignsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      statusCode: z.string().trim().max(32).optional(),
      campaignType: z.string().trim().max(32).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.listCampaigns(context, data.tenantId, {
      statusCode: data.statusCode,
      campaignType: data.campaignType,
    })
  })

export const createCampaignServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: campaignSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.createCampaign(context, data.tenantId, data.input)
  })

export const updateCampaignServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: campaignSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_SEND)
    return commsService.updateCampaign(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const listTicketsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      statusCode: z.string().trim().max(32).optional(),
      priorityCode: z.string().trim().max(32).optional(),
      categoryCode: z.string().trim().max(32).optional(),
      studentId: z.string().uuid().optional(),
      guardianId: z.string().uuid().optional(),
      assignedStaffId: z.string().uuid().optional(),
      search: z.string().trim().max(120).optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.listTickets(
      context,
      data.tenantId,
      {
        statusCode: data.statusCode,
        priorityCode: data.priorityCode,
        categoryCode: data.categoryCode,
        studentId: data.studentId,
        guardianId: data.guardianId,
        assignedStaffId: data.assignedStaffId,
        search: data.search,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const createTicketServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: ticketSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.createTicket(context, data.tenantId, data.input)
  })

export const updateTicketServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: ticketUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.updateTicket(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const getTicketSummaryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.getTicketSummary(context, data.tenantId)
  })

export const listNotificationRulesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      triggerCode: z.string().trim().max(64).optional(),
      isActive: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, CRM_VIEW)
    return commsService.listNotificationRules(context, data.tenantId, {
      triggerCode: data.triggerCode,
      isActive: data.isActive,
    })
  })

export const createNotificationRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: notificationRuleSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, 'school.settings.manage')
    return commsService.createNotificationRule(
      context,
      data.tenantId,
      data.input,
    )
  })

export const updateNotificationRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({ input: notificationRuleSchema.partial() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, 'school.settings.manage')
    return commsService.updateNotificationRule(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteNotificationRuleServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, 'school.settings.manage')
    return commsService.deleteNotificationRule(context, data.tenantId, data.id)
  })

// --- Transport --------------------------------------------------------------

export const listRoutesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      campusId: z.string().uuid().optional(),
      ...includeInactive,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.listRoutes(context, data.tenantId, {
      campusId: data.campusId,
      includeInactive: data.includeInactive,
    })
  })

export const createRouteServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: transportRouteSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.createRoute(context, data.tenantId, data.input)
  })

export const updateRouteServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({ input: transportRouteSchema.partial() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.updateRoute(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteRouteServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.deleteRoute(context, data.tenantId, data.id)
  })

export const createStopServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: transportStopSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.createStop(context, data.tenantId, data.input)
  })

export const updateStopServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: transportStopSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.updateStop(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const deleteStopServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.deleteStop(context, data.tenantId, data.id)
  })

export const listBusesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      routeId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
      ...includeInactive,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.listBuses(context, data.tenantId, {
      routeId: data.routeId,
      statusCode: data.statusCode,
      includeInactive: data.includeInactive,
    })
  })

export const createBusServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: busSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.createBus(context, data.tenantId, data.input)
  })

export const updateBusServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: busSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.updateBus(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const listTransportAssignmentsServerFn = createServerFn({
  method: 'POST',
})
  .inputValidator(
    schoolBase.extend({
      routeId: z.string().uuid().optional(),
      studentId: z.string().uuid().optional(),
      busId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.listTransportAssignments(context, data.tenantId, {
      routeId: data.routeId,
      studentId: data.studentId,
      busId: data.busId,
      statusCode: data.statusCode,
    })
  })

export const assignTransportServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: transportAssignmentSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.assignTransport(context, data.tenantId, data.input)
  })

export const endTransportAssignmentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ endDate: z.coerce.date() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.endTransportAssignment(
      context,
      data.tenantId,
      data.id,
      data.endDate,
    )
  })

export const getTransportSummaryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, TRANSPORT)
    return servicesService.getTransportSummary(context, data.tenantId)
  })

// --- Library ----------------------------------------------------------------

export const listBooksServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      categoryCode: z.string().trim().max(32).optional(),
      statusCode: z.string().trim().max(32).optional(),
      search: z.string().trim().max(120).optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, LIBRARY)
    return servicesService.listBooks(
      context,
      data.tenantId,
      {
        categoryCode: data.categoryCode,
        statusCode: data.statusCode,
        search: data.search,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const createBookServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: libraryBookSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, LIBRARY)
    return servicesService.createBook(context, data.tenantId, data.input)
  })

export const updateBookServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: libraryBookSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, LIBRARY)
    return servicesService.updateBook(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const listLibraryIssuesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      bookId: z.string().uuid().optional(),
      studentId: z.string().uuid().optional(),
      statusCode: z.string().trim().max(32).optional(),
      overdueOn: z.coerce.date().optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, LIBRARY)
    return servicesService.listLibraryIssues(
      context,
      data.tenantId,
      {
        bookId: data.bookId,
        studentId: data.studentId,
        statusCode: data.statusCode,
        overdueOn: data.overdueOn,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const issueBookServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: issueBookSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, LIBRARY)
    return servicesService.issueBook(context, data.tenantId, data.input)
  })

export const returnBookServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: returnBookSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, LIBRARY)
    return servicesService.returnBook(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const getLibrarySummaryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, LIBRARY)
    return servicesService.getLibrarySummary(context, data.tenantId)
  })

// --- Health + discipline ----------------------------------------------------

export const listHealthNotesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      studentId: z.string().uuid().optional(),
      noteType: z.string().trim().max(32).optional(),
      severityCode: z.string().trim().max(32).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HEALTH)
    return servicesService.listHealthNotes(
      context,
      data.tenantId,
      {
        studentId: data.studentId,
        noteType: data.noteType,
        severityCode: data.severityCode,
        from: data.from,
        to: data.to,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const createHealthNoteServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: healthNoteSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HEALTH)
    return servicesService.createHealthNote(context, data.tenantId, data.input)
  })

export const updateHealthNoteServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId.extend({ input: healthNoteSchema.partial() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HEALTH)
    return servicesService.updateHealthNote(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const notifyHealthParentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, HEALTH)
    return servicesService.markHealthParentNotified(
      context,
      data.tenantId,
      data.id,
    )
  })

export const listDisciplineRecordsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      studentId: z.string().uuid().optional(),
      sectionId: z.string().uuid().optional(),
      recordType: z.string().trim().max(32).optional(),
      severityCode: z.string().trim().max(32).optional(),
      statusCode: z.string().trim().max(32).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      ...page,
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, DISCIPLINE)
    return servicesService.listDisciplineRecords(
      context,
      data.tenantId,
      {
        studentId: data.studentId,
        sectionId: data.sectionId,
        recordType: data.recordType,
        severityCode: data.severityCode,
        statusCode: data.statusCode,
        from: data.from,
        to: data.to,
      },
      { skip: data.skip, take: data.take },
    )
  })

export const createDisciplineRecordServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ input: disciplineRecordSchema }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, DISCIPLINE)
    return servicesService.createDisciplineRecord(
      context,
      data.tenantId,
      data.input,
    )
  })

export const updateDisciplineRecordServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolWithId.extend({ input: disciplineRecordSchema.partial() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, DISCIPLINE)
    return servicesService.updateDisciplineRecord(
      context,
      data.tenantId,
      data.id,
      data.input,
    )
  })

export const notifyDisciplineParentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolWithId)
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, DISCIPLINE)
    return servicesService.markDisciplineParentNotified(
      context,
      data.tenantId,
      data.id,
    )
  })

export const getBehaviorSummaryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(schoolBase.extend({ studentId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, DISCIPLINE)
    return servicesService.getBehaviorSummary(
      context,
      data.tenantId,
      data.studentId,
    )
  })

export const getServicesAnalyticsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, REPORTS_VIEW)
    return servicesService.getDisciplineAnalytics(context, data.tenantId, {
      from: data.from,
      to: data.to,
    })
  })

// --- Reports ----------------------------------------------------------------

export const getSchoolDashboardServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ academicYearId: z.string().uuid().optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, REPORTS_VIEW)
    return reportsService.getSchoolDashboard(context, data.tenantId, {
      academicYearId: data.academicYearId,
    })
  })

export const getAdmissionsAnalyticsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ academicYearId: z.string().uuid().optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, REPORTS_VIEW)
    return reportsService.getAdmissionsAnalytics(context, data.tenantId, {
      academicYearId: data.academicYearId,
    })
  })

export const getAcademicAnalyticsServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ academicYearId: z.string().uuid().optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, REPORTS_VIEW)
    return reportsService.getAcademicAnalytics(context, data.tenantId, {
      academicYearId: data.academicYearId,
    })
  })

export const getAttendanceReportServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, REPORTS_VIEW)
    return reportsService.getAttendanceReport(context, data.tenantId, {
      from: data.from,
      to: data.to,
    })
  })

export const getProgressionReportServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    schoolBase.extend({ academicYearId: z.string().uuid().optional() }),
  )
  .handler(async ({ data }) => {
    const context = await resolveSchoolContext(data, REPORTS_VIEW)
    return reportsService.getProgressionReport(context, data.tenantId, {
      academicYearId: data.academicYearId,
    })
  })
