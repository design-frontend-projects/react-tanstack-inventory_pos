import { z } from 'zod'
import {
  code,
  decimalInput,
  isoDate,
  longText,
  money,
  name,
  optionalUuid,
  shortText,
  uuid,
} from '#/features/school/validation'

// Zod schemas for school finance, inventory, communication, and the optional
// student-service extensions (transport, library, health, discipline).

const valueType = z.enum(['percentage', 'fixed'])

// --- Fee setup --------------------------------------------------------------

export const feeCategorySchema = z.object({
  code,
  name,
  nameAr: shortText,
  categoryType: z
    .enum([
      'tuition',
      'registration',
      'materials',
      'transport',
      'activity',
      'exam',
      'penalty',
      'other',
    ])
    .optional(),
  frequencyCode: z.enum(['once', 'monthly', 'term', 'annual']).optional(),
  isRefundable: z.boolean().optional(),
  isMandatory: z.boolean().optional(),
  isTaxable: z.boolean().optional(),
  taxRateId: optionalUuid,
  revenueAccountId: optionalUuid,
  receivableAccountId: optionalUuid,
  displayOrder: z.coerce.number().int().min(0).max(500).optional(),
  isActive: z.boolean().optional(),
})

export const feeStructureSchema = z.object({
  campusId: optionalUuid,
  academicYearId: uuid,
  gradeLevelId: optionalUuid,
  code,
  name,
  currencyCode: z.string().trim().length(3).optional(),
  billingCycle: z.enum(['once', 'monthly', 'term', 'annual']).optional(),
  installmentCount: z.coerce.number().int().min(1).max(24).optional(),
  dueDayOfMonth: z.coerce.number().int().min(1).max(28).nullish(),
  effectiveFrom: isoDate.nullish(),
  effectiveTo: isoDate.nullish(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

export const feeStructureLineSchema = z.object({
  feeStructureId: uuid,
  feeCategoryId: uuid,
  termId: optionalUuid,
  amount: money,
  frequencyCode: z.enum(['once', 'monthly', 'term', 'annual']).optional(),
  isMandatory: z.boolean().optional(),
  isProrated: z.boolean().optional(),
  dueOffsetDays: z.coerce.number().int().min(0).max(365).optional(),
  displayOrder: z.coerce.number().int().min(0).max(500).optional(),
})

export const discountRuleSchema = z.object({
  code,
  name,
  discountType: z
    .enum(['sibling', 'staff', 'early_payment', 'merit', 'need', 'other'])
    .optional(),
  valueType: valueType.optional(),
  valueAmount: money,
  maxAmount: money.nullish(),
  appliesToCategoryId: optionalUuid,
  gradeLevelId: optionalUuid,
  minSiblings: z.coerce.number().int().min(0).max(10).nullish(),
  conditionJson: z.record(z.string(), z.unknown()).optional(),
  priority: z.coerce.number().int().min(0).max(1000).optional(),
  isStackable: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  validFrom: isoDate.nullish(),
  validTo: isoDate.nullish(),
  isActive: z.boolean().optional(),
})

export const penaltyRuleSchema = z.object({
  code,
  name,
  appliesToCategoryId: optionalUuid,
  graceDays: z.coerce.number().int().min(0).max(365).optional(),
  valueType: valueType.optional(),
  valueAmount: money,
  chargeFrequency: z.enum(['once', 'daily', 'weekly', 'monthly']).optional(),
  maxAmount: money.nullish(),
  isAutomatic: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

export const scholarshipSchema = z.object({
  studentId: optionalUuid,
  academicYearId: optionalUuid,
  code,
  name,
  scholarshipType: z
    .enum(['merit', 'need', 'sports', 'staff', 'sponsor', 'other'])
    .optional(),
  sponsorName: shortText,
  valueType: valueType.optional(),
  valueAmount: money,
  maxAmount: money.nullish(),
  appliesToCategoryId: optionalUuid,
  validFrom: isoDate.nullish(),
  validTo: isoDate.nullish(),
  documentPath: shortText,
  notes: longText,
})

// --- Billing ----------------------------------------------------------------

export const generateInvoiceSchema = z.object({
  studentId: uuid,
  academicYearId: uuid.optional(),
  termId: optionalUuid,
  feeStructureId: uuid.optional(),
  invoiceDate: isoDate.optional(),
  dueDate: isoDate.optional(),
  applyDiscounts: z.boolean().optional(),
  applyScholarships: z.boolean().optional(),
  installmentCount: z.coerce.number().int().min(1).max(24).optional(),
})

export const generateInvoiceBatchSchema = z.object({
  sectionId: uuid.optional(),
  gradeLevelId: uuid.optional(),
  academicYearId: uuid.optional(),
  termId: optionalUuid,
  invoiceDate: isoDate.optional(),
  dueDate: isoDate.optional(),
})

export const invoiceFiltersSchema = z.object({
  studentId: uuid.optional(),
  academicYearId: uuid.optional(),
  termId: uuid.optional(),
  sectionId: uuid.optional(),
  gradeLevelId: uuid.optional(),
  campusId: uuid.optional(),
  statusCode: z.string().trim().max(32).optional(),
  paymentStatus: z.string().trim().max(32).optional(),
  overdueOn: isoDate.optional(),
  search: z.string().trim().max(120).optional(),
})

export const collectPaymentSchema = z.object({
  studentId: uuid,
  invoiceId: optionalUuid,
  installmentId: optionalUuid,
  guardianId: optionalUuid,
  paymentDate: isoDate.optional(),
  amount: money.refine((value) => value > 0, {
    message: 'Enter an amount greater than zero.',
  }),
  methodCode: z
    .enum(['cash', 'card', 'bank_transfer', 'cheque', 'online', 'wallet'])
    .optional(),
  referenceNumber: shortText,
  bankName: shortText,
  chequeNumber: shortText,
  chequeDate: isoDate.nullish(),
  cashAccountId: optionalUuid,
  notes: longText,
})

export const paymentFiltersSchema = z.object({
  studentId: uuid.optional(),
  invoiceId: uuid.optional(),
  methodCode: z.string().trim().max(32).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  search: z.string().trim().max(120).optional(),
})

export const refundRequestSchema = z.object({
  studentId: uuid,
  invoiceId: optionalUuid,
  paymentId: optionalUuid,
  amount: money.refine((value) => value > 0, {
    message: 'Enter an amount greater than zero.',
  }),
  refundDate: isoDate.optional(),
  reasonCode: shortText,
  reason: longText,
  methodCode: z.enum(['cash', 'bank_transfer', 'cheque', 'credit']).optional(),
})

export const reasonSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
})

// --- Inventory --------------------------------------------------------------

export const stockIssueSchema = z.object({
  campusId: optionalUuid,
  issueDate: isoDate,
  recipientType: z
    .enum(['student', 'staff', 'section', 'department'])
    .optional(),
  studentId: optionalUuid,
  staffProfileId: optionalUuid,
  sectionId: optionalUuid,
  warehouseId: optionalUuid,
  locationId: optionalUuid,
  purposeCode: z
    .enum(['issue', 'replacement', 'loan', 'consumption'])
    .optional(),
  isChargeable: z.boolean().optional(),
  notes: longText,
  lines: z
    .array(
      z.object({
        productId: uuid,
        productName: shortText,
        quantity: z.coerce.number().min(0.001).max(1_000_000),
        uomId: optionalUuid,
        unitCost: z.coerce.number().min(0).max(1_000_000).optional(),
        notes: longText,
      }),
    )
    .min(1)
    .max(100),
})

export const itemUsageSchema = z.object({
  stockIssueId: optionalUuid,
  productId: uuid,
  productName: shortText,
  usageType: z
    .enum(['issue', 'consumption', 'damage', 'loss', 'return'])
    .optional(),
  campusId: optionalUuid,
  sectionId: optionalUuid,
  departmentId: optionalUuid,
  studentId: optionalUuid,
  staffProfileId: optionalUuid,
  quantity: z.coerce.number().min(0.001).max(1_000_000),
  uomId: optionalUuid,
  unitCost: z.coerce.number().min(0).max(1_000_000).optional(),
  totalCost: z.coerce.number().min(0).max(1_000_000_000).optional(),
  usedOn: isoDate,
  isDamaged: z.boolean().optional(),
  isLost: z.boolean().optional(),
  notes: longText,
})

export const assetAssignmentSchema = z.object({
  assetId: optionalUuid,
  productId: optionalUuid,
  assetTag: code,
  assetName: name,
  campusId: optionalUuid,
  roomId: optionalUuid,
  assigneeType: z.enum(['room', 'staff', 'student', 'department']).optional(),
  staffProfileId: optionalUuid,
  studentId: optionalUuid,
  departmentId: optionalUuid,
  assignedOn: isoDate,
  dueBackOn: isoDate.nullish(),
  conditionCode: z.enum(['new', 'good', 'fair', 'poor']).optional(),
  notes: longText,
})

export const assetReturnSchema = z.object({
  conditionCode: z.enum(['new', 'good', 'fair', 'poor']).optional(),
  isDamaged: z.boolean().optional(),
  isLost: z.boolean().optional(),
  chargedAmount: money.nullish(),
  notes: longText,
})

export const purchaseRequestSchema = z.object({
  purchaseRequisitionId: optionalUuid,
  campusId: optionalUuid,
  departmentId: optionalUuid,
  requestedByStaffId: optionalUuid,
  purposeCode: z
    .enum(['supplies', 'equipment', 'books', 'maintenance', 'other'])
    .optional(),
  academicYearId: optionalUuid,
  budgetAmount: money.nullish(),
  neededOn: isoDate.nullish(),
  notes: longText,
})

// --- Communication ----------------------------------------------------------

export const messageTemplateSchema = z.object({
  code,
  name,
  channelCode: z.enum(['email', 'sms', 'whatsapp', 'in_app']).optional(),
  languageCode: z.enum(['en', 'ar']).optional(),
  subject: shortText,
  bodyTemplate: z.string().trim().min(1).max(4000),
  categoryCode: z
    .enum([
      'general',
      'attendance',
      'finance',
      'academics',
      'admissions',
      'health',
      'discipline',
      'transport',
    ])
    .optional(),
  variables: z.array(z.string().trim().max(64)).max(30).optional(),
  isActive: z.boolean().optional(),
})

export const sendMessageSchema = z
  .object({
    channelCode: z.enum(['email', 'sms', 'whatsapp', 'in_app']),
    messageType: z
      .enum(['announcement', 'reminder', 'alert', 'direct', 'campaign'])
      .optional(),
    templateId: optionalUuid,
    subject: shortText,
    body: z.string().trim().max(4000).nullish(),
    studentIds: z.array(uuid).max(500).optional(),
    sectionIds: z.array(uuid).max(50).optional(),
    guardianIds: z.array(uuid).max(500).optional(),
    triggerCode: shortText,
    relatedEntityType: shortText,
    relatedEntityId: optionalUuid,
    campaignLinkId: optionalUuid,
  })
  .refine(
    (value) =>
      (value.studentIds?.length ?? 0) +
        (value.sectionIds?.length ?? 0) +
        (value.guardianIds?.length ?? 0) >
      0,
    { message: 'Choose at least one recipient group.', path: ['sectionIds'] },
  )
  .refine((value) => Boolean(value.templateId) || Boolean(value.body), {
    message: 'Write a message or pick a template.',
    path: ['body'],
  })

export const announcementSchema = z.object({
  campusId: optionalUuid,
  academicYearId: optionalUuid,
  title: name,
  body: z.string().trim().min(1).max(4000),
  categoryCode: z
    .enum([
      'general',
      'attendance',
      'finance',
      'academics',
      'admissions',
      'health',
      'discipline',
      'transport',
      'event',
    ])
    .optional(),
  audienceCode: z
    .enum(['all', 'guardians', 'students', 'staff', 'section'])
    .optional(),
  gradeLevelId: optionalUuid,
  sectionId: optionalUuid,
  templateId: optionalUuid,
  channelCodes: z
    .array(z.enum(['email', 'sms', 'whatsapp', 'in_app']))
    .min(1)
    .max(4)
    .optional(),
  priorityCode: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  isPinned: z.boolean().optional(),
  attachmentPath: shortText,
  publishAt: isoDate.nullish(),
  expiresAt: isoDate.nullish(),
})

export const announcementFiltersSchema = z.object({
  statusCode: z.string().trim().max(32).optional(),
  categoryCode: z.string().trim().max(32).optional(),
  audienceCode: z.string().trim().max(32).optional(),
  isPinned: z.boolean().optional(),
  search: z.string().trim().max(120).optional(),
})

export const campaignSchema = z.object({
  crmCampaignId: optionalUuid,
  code,
  name,
  campaignType: z
    .enum(['admissions', 'retention', 'fundraising', 'event', 'other'])
    .optional(),
  audienceCode: z.enum(['guardians', 'students', 'staff', 'leads']).optional(),
  templateId: optionalUuid,
  academicYearId: optionalUuid,
  gradeLevelId: optionalUuid,
  startsAt: isoDate.nullish(),
  endsAt: isoDate.nullish(),
})

export const ticketSchema = z
  .object({
    crmTicketId: optionalUuid,
    campusId: optionalUuid,
    subjectType: z.enum(['student', 'guardian', 'staff', 'other']).optional(),
    studentId: optionalUuid,
    guardianId: optionalUuid,
    staffProfileId: optionalUuid,
    categoryCode: z
      .enum([
        'general',
        'academics',
        'finance',
        'transport',
        'facilities',
        'behaviour',
        'complaint',
      ])
      .optional(),
    priorityCode: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
    title: name,
    description: longText,
    assignedStaffId: optionalUuid,
    dueAt: isoDate.nullish(),
  })
  .refine(
    (value) => value.studentId || value.guardianId || value.staffProfileId,
    {
      message: 'Link the ticket to a student, guardian, or staff member.',
      path: ['studentId'],
    },
  )

export const ticketUpdateSchema = z.object({
  statusCode: z
    .enum(['open', 'in_progress', 'waiting', 'resolved', 'closed'])
    .optional(),
  priorityCode: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  assignedStaffId: optionalUuid,
  resolutionNote: longText,
  satisfactionScore: z.coerce.number().int().min(1).max(5).nullish(),
})

export const notificationRuleSchema = z.object({
  code,
  name,
  triggerCode: z.string().trim().min(1).max(64),
  channelCodes: z
    .array(z.enum(['email', 'sms', 'whatsapp', 'in_app']))
    .min(1)
    .max(4)
    .optional(),
  templateId: optionalUuid,
  audienceCode: z.enum(['guardians', 'students', 'staff', 'admins']).optional(),
  conditionJson: z.record(z.string(), z.unknown()).optional(),
  delayMinutes: z.coerce.number().int().min(0).max(10_080).optional(),
  quietHoursFrom: shortText,
  quietHoursTo: shortText,
  isActive: z.boolean().optional(),
})

// --- Transport --------------------------------------------------------------

export const transportRouteSchema = z.object({
  campusId: optionalUuid,
  code,
  name,
  directionCode: z.enum(['pickup', 'drop', 'both']).optional(),
  distanceKm: decimalInput.nullish(),
  estimatedMinutes: z.coerce.number().int().min(0).max(600).nullish(),
  departureTime: shortText,
  returnTime: shortText,
  monthlyFee: money.nullish(),
  feeCategoryId: optionalUuid,
  capacity: z.coerce.number().int().min(0).max(200).nullish(),
  isActive: z.boolean().optional(),
})

export const transportStopSchema = z.object({
  routeId: uuid,
  code,
  name,
  sequence: z.coerce.number().int().min(1).max(200).optional(),
  landmark: shortText,
  latitude: decimalInput.nullish(),
  longitude: decimalInput.nullish(),
  pickupTime: shortText,
  dropTime: shortText,
  monthlyFee: money.nullish(),
  isActive: z.boolean().optional(),
})

export const busSchema = z.object({
  campusId: optionalUuid,
  routeId: optionalUuid,
  busCode: code,
  plateNumber: z.string().trim().min(1).max(32),
  model: shortText,
  manufactureYear: z.coerce.number().int().min(1950).max(2100).nullish(),
  seatCapacity: z.coerce.number().int().min(0).max(120).optional(),
  driverStaffId: optionalUuid,
  attendantStaffId: optionalUuid,
  assetId: optionalUuid,
  gpsDeviceId: shortText,
  insuranceExpiry: isoDate.nullish(),
  licenseExpiry: isoDate.nullish(),
  lastServiceOn: isoDate.nullish(),
  nextServiceOn: isoDate.nullish(),
  isActive: z.boolean().optional(),
})

export const transportAssignmentSchema = z.object({
  studentId: uuid,
  academicYearId: optionalUuid,
  routeId: uuid,
  stopId: optionalUuid,
  busId: optionalUuid,
  directionCode: z.enum(['pickup', 'drop', 'both']).optional(),
  seatNumber: shortText,
  monthlyFee: money.nullish(),
  startDate: isoDate,
  endDate: isoDate.nullish(),
})

// --- Library ----------------------------------------------------------------

export const libraryBookSchema = z.object({
  campusId: optionalUuid,
  productId: optionalUuid,
  accessionNumber: code,
  isbn: shortText,
  title: name,
  author: shortText,
  publisher: shortText,
  edition: shortText,
  publishedYear: z.coerce.number().int().min(1000).max(2100).nullish(),
  languageCode: z.enum(['en', 'ar', 'fr', 'other']).optional(),
  categoryCode: z
    .enum([
      'general',
      'fiction',
      'reference',
      'science',
      'history',
      'religion',
      'textbook',
    ])
    .optional(),
  deweyCode: shortText,
  shelfLocation: shortText,
  totalCopies: z.coerce.number().int().min(1).max(10_000).optional(),
  availableCopies: z.coerce.number().int().min(0).max(10_000).optional(),
  unitPrice: money.nullish(),
  loanDays: z.coerce.number().int().min(1).max(365).optional(),
  isReferenceOnly: z.boolean().optional(),
  coverPath: shortText,
  isActive: z.boolean().optional(),
})

export const issueBookSchema = z
  .object({
    bookId: uuid,
    borrowerType: z.enum(['student', 'staff']).optional(),
    studentId: optionalUuid,
    staffProfileId: optionalUuid,
    issuedOn: isoDate.optional(),
    dueOn: isoDate.optional(),
    isReservation: z.boolean().optional(),
    notes: longText,
  })
  .refine((value) => value.studentId || value.staffProfileId, {
    message: 'Choose the borrower.',
    path: ['studentId'],
  })

export const returnBookSchema = z.object({
  returnedOn: isoDate.optional(),
  conditionOnReturn: z.enum(['good', 'fair', 'damaged']).nullish(),
  isDamaged: z.boolean().optional(),
  isLost: z.boolean().optional(),
  lateFeePerDay: money.optional(),
  damageFeeAmount: money.optional(),
  feeWaived: z.boolean().optional(),
})

// --- Health -----------------------------------------------------------------

export const healthNoteSchema = z
  .object({
    campusId: optionalUuid,
    studentId: optionalUuid,
    staffProfileId: optionalUuid,
    noteType: z
      .enum([
        'clinic_visit',
        'medication',
        'incident',
        'screening',
        'follow_up',
      ])
      .optional(),
    occurredAt: isoDate,
    complaint: longText,
    diagnosis: longText,
    treatment: longText,
    medicationGiven: shortText,
    dosage: shortText,
    temperatureC: decimalInput.nullish(),
    bloodPressure: shortText,
    pulseRate: z.coerce.number().int().min(0).max(300).nullish(),
    severityCode: z.enum(['low', 'medium', 'high', 'critical']).optional(),
    attendedByStaffId: optionalUuid,
    outcomeCode: z
      .enum(['returned_to_class', 'sent_home', 'referred', 'hospitalised'])
      .optional(),
    referredTo: shortText,
    followUpOn: isoDate.nullish(),
    sentHome: z.boolean().optional(),
    documentPath: shortText,
    isConfidential: z.boolean().optional(),
    notes: longText,
  })
  .refine((value) => value.studentId || value.staffProfileId, {
    message: 'Link the note to a student or staff member.',
    path: ['studentId'],
  })

// --- Discipline -------------------------------------------------------------

export const disciplineRecordSchema = z.object({
  campusId: optionalUuid,
  studentId: uuid,
  sectionId: optionalUuid,
  academicYearId: optionalUuid,
  recordType: z
    .enum(['incident', 'warning', 'reward', 'counseling'])
    .optional(),
  categoryCode: z
    .enum([
      'behavior',
      'attendance',
      'uniform',
      'academic_honesty',
      'bullying',
      'property',
      'other',
    ])
    .optional(),
  severityCode: z.enum(['minor', 'moderate', 'major', 'severe']).optional(),
  occurredAt: isoDate,
  location: shortText,
  title: name,
  description: longText,
  pointsDelta: z.coerce.number().int().min(-100).max(100).optional(),
  reportedByStaffId: optionalUuid,
  witnessNames: shortText,
  actionCode: z
    .enum([
      'verbal_warning',
      'written_warning',
      'detention',
      'suspension',
      'community_service',
      'parent_meeting',
      'none',
    ])
    .nullish(),
  actionDetail: longText,
  actionFromDate: isoDate.nullish(),
  actionToDate: isoDate.nullish(),
  counselingNotes: longText,
  counselorStaffId: optionalUuid,
  documentPath: shortText,
  isConfidential: z.boolean().optional(),
})

export type FeeCategoryInput = z.infer<typeof feeCategorySchema>
export type FeeStructureInput = z.infer<typeof feeStructureSchema>
export type FeeStructureLineInput = z.infer<typeof feeStructureLineSchema>
export type DiscountRuleInput = z.infer<typeof discountRuleSchema>
export type PenaltyRuleInput = z.infer<typeof penaltyRuleSchema>
export type ScholarshipInput = z.infer<typeof scholarshipSchema>
export type GenerateInvoiceInput = z.infer<typeof generateInvoiceSchema>
export type CollectPaymentInput = z.infer<typeof collectPaymentSchema>
export type RefundRequestInput = z.infer<typeof refundRequestSchema>
export type StockIssueInput = z.infer<typeof stockIssueSchema>
export type AssetAssignmentInput = z.infer<typeof assetAssignmentSchema>
export type PurchaseRequestInput = z.infer<typeof purchaseRequestSchema>
export type MessageTemplateInput = z.infer<typeof messageTemplateSchema>
export type AnnouncementInput = z.infer<typeof announcementSchema>
export type SendMessageInput = z.infer<typeof sendMessageSchema>
export type CampaignInput = z.infer<typeof campaignSchema>
export type TicketInput = z.infer<typeof ticketSchema>
export type NotificationRuleInput = z.infer<typeof notificationRuleSchema>
export type TransportRouteInput = z.infer<typeof transportRouteSchema>
export type TransportStopInput = z.infer<typeof transportStopSchema>
export type BusInput = z.infer<typeof busSchema>
export type TransportAssignmentInput = z.infer<typeof transportAssignmentSchema>
export type LibraryBookInput = z.infer<typeof libraryBookSchema>
export type IssueBookInput = z.infer<typeof issueBookSchema>
export type ReturnBookInput = z.infer<typeof returnBookSchema>
export type HealthNoteInput = z.infer<typeof healthNoteSchema>
export type DisciplineRecordInput = z.infer<typeof disciplineRecordSchema>
