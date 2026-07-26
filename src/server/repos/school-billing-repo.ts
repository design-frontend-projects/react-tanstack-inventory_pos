import { prisma } from '#/server/db/client'
import { definedOnly } from '#/server/school/school-dto'
import type { PrismaClientLike } from '#/server/db/types'

// Tenant-scoped data access for student billing documents: invoices and their
// items, installment schedules, payments/receipts, and refunds. Fee *setup*
// (categories, structures, rules, scholarships) lives in school-fee-repo.ts.

const alive = (tenantId: string) => ({ tenantId, deletedAt: null })

const auditCreate = (actorId: string | null) => ({
  createdBy: actorId,
  updatedBy: actorId,
})

// --- Invoices ---------------------------------------------------------------

export interface InvoiceWriteInput {
  campusId: string
  academicYearId: string
  termId?: string | null
  studentId: string
  enrollmentId?: string | null
  gradeLevelId?: string | null
  sectionId?: string | null
  feeStructureId?: string | null
  invoiceNumber: string
  invoiceDate: Date
  dueDate: Date
  currencyCode?: string
  subtotalAmount: string | number
  discountAmount?: string | number
  scholarshipAmount?: string | number
  taxAmount?: string | number
  penaltyAmount?: string | number
  totalAmount: string | number
  balanceAmount: string | number
  statusCode?: string
  paymentStatus?: string
  notes?: string | null
}

export interface InvoiceItemWriteInput {
  invoiceId: string
  feeCategoryId: string
  feeStructureLineId?: string | null
  description: string
  quantity?: string | number
  unitAmount: string | number
  discountAmount?: string | number
  taxRateId?: string | null
  taxAmount?: string | number
  lineTotal: string | number
  revenueAccountId?: string | null
  displayOrder?: number
}

export interface InvoiceFilters {
  studentId?: string
  academicYearId?: string
  termId?: string
  sectionId?: string
  gradeLevelId?: string
  campusId?: string
  statusCode?: string
  paymentStatus?: string
  overdueOn?: Date
  search?: string
}

function invoiceWhere(tenantId: string, filters: InvoiceFilters) {
  return {
    ...alive(tenantId),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.academicYearId
      ? { academicYearId: filters.academicYearId }
      : {}),
    ...(filters.termId ? { termId: filters.termId } : {}),
    ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
    ...(filters.gradeLevelId ? { gradeLevelId: filters.gradeLevelId } : {}),
    ...(filters.campusId ? { campusId: filters.campusId } : {}),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.paymentStatus ? { paymentStatus: filters.paymentStatus } : {}),
    ...(filters.overdueOn
      ? {
          dueDate: { lt: filters.overdueOn },
          paymentStatus: { in: ['unpaid', 'partial'] },
        }
      : {}),
    ...(filters.search
      ? {
          invoiceNumber: {
            contains: filters.search,
            mode: 'insensitive' as const,
          },
        }
      : {}),
  }
}

export async function listInvoices(
  tenantId: string,
  filters: InvoiceFilters = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = invoiceWhere(tenantId, filters)
  const [rows, total] = await Promise.all([
    client.schoolStudentInvoice.findMany({
      where,
      orderBy: { invoiceDate: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolStudentInvoice.count({ where }),
  ])
  return { rows, total }
}

export function findInvoiceById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentInvoice.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function listInvoiceItems(
  tenantId: string,
  invoiceId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentInvoiceItem.findMany({
    where: { ...alive(tenantId), invoiceId },
    orderBy: { displayOrder: 'asc' },
  })
}

// Guards against double-billing the same student for the same term/structure.
export function findExistingInvoiceForPeriod(
  tenantId: string,
  studentId: string,
  academicYearId: string,
  termId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentInvoice.findFirst({
    where: {
      ...alive(tenantId),
      studentId,
      academicYearId,
      termId,
      statusCode: { not: 'cancelled' },
    },
  })
}

export function createInvoice(
  tenantId: string,
  input: InvoiceWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentInvoice.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export function createInvoiceItems(
  tenantId: string,
  items: Array<InvoiceItemWriteInput>,
  client: PrismaClientLike = prisma,
) {
  if (items.length === 0) {
    return Promise.resolve({ count: 0 })
  }

  return client.schoolStudentInvoiceItem.createMany({
    data: items.map((item) => ({ tenantId, ...item })),
  })
}

export async function updateInvoice(
  tenantId: string,
  id: string,
  input: {
    dueDate?: Date
    statusCode?: string
    paymentStatus?: string
    discountAmount?: string | number
    scholarshipAmount?: string | number
    penaltyAmount?: string | number
    taxAmount?: string | number
    totalAmount?: string | number
    paidAmount?: string | number
    refundedAmount?: string | number
    balanceAmount?: string | number
    finInvoiceId?: string | null
    journalEntryId?: string | null
    postedAt?: Date | null
    cancelledAt?: Date | null
    notifiedAt?: Date | null
    lastReminderAt?: Date | null
    notes?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStudentInvoice.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findInvoiceById(tenantId, id, client)
}

export async function softDeleteInvoice(
  tenantId: string,
  id: string,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  // Only a draft invoice with no money against it may be removed.
  const result = await client.schoolStudentInvoice.updateMany({
    where: { id, ...alive(tenantId), statusCode: 'draft', paidAmount: 0 },
    data: { deletedAt: new Date(), deletedBy: actorId },
  })
  return result.count > 0
}

export function sumInvoiceTotals(
  tenantId: string,
  filters: InvoiceFilters = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentInvoice.aggregate({
    where: invoiceWhere(tenantId, filters),
    _sum: {
      totalAmount: true,
      paidAmount: true,
      balanceAmount: true,
      discountAmount: true,
      scholarshipAmount: true,
      penaltyAmount: true,
      refundedAmount: true,
    },
    _count: { _all: true },
  })
}

export function sumInvoicesByPaymentStatus(
  tenantId: string,
  filters: { academicYearId?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentInvoice.groupBy({
    by: ['paymentStatus'],
    where: {
      ...alive(tenantId),
      statusCode: { not: 'cancelled' },
      ...(filters.academicYearId
        ? { academicYearId: filters.academicYearId }
        : {}),
    },
    _sum: { totalAmount: true, paidAmount: true, balanceAmount: true },
    _count: { _all: true },
  })
}

export function sumInvoicesByGrade(
  tenantId: string,
  academicYearId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentInvoice.groupBy({
    by: ['gradeLevelId'],
    where: {
      ...alive(tenantId),
      academicYearId,
      statusCode: { not: 'cancelled' },
    },
    _sum: { totalAmount: true, paidAmount: true, balanceAmount: true },
  })
}

// Open invoices past their due date — the aging report and penalty job input.
export function listOverdueInvoices(
  tenantId: string,
  asOf: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentInvoice.findMany({
    where: {
      ...alive(tenantId),
      statusCode: { notIn: ['draft', 'cancelled'] },
      paymentStatus: { in: ['unpaid', 'partial'] },
      dueDate: { lt: asOf },
    },
    orderBy: { dueDate: 'asc' },
    take: 2000,
  })
}

// --- Installments -----------------------------------------------------------

export interface InstallmentWriteInput {
  studentId: string
  invoiceId?: string | null
  feeStructureId?: string | null
  sequence: number
  dueDate: Date
  amount: string | number
}

export function listInstallments(
  tenantId: string,
  filters: { studentId?: string; invoiceId?: string; statusCode?: string } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeInstallment.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.invoiceId ? { invoiceId: filters.invoiceId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    },
    orderBy: [{ dueDate: 'asc' }, { sequence: 'asc' }],
  })
}

export function createInstallments(
  tenantId: string,
  rows: Array<InstallmentWriteInput>,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  if (rows.length === 0) {
    return Promise.resolve({ count: 0 })
  }

  return client.schoolFeeInstallment.createMany({
    data: rows.map((row) => ({ tenantId, ...row, ...auditCreate(actorId) })),
  })
}

export function updateInstallment(
  tenantId: string,
  id: string,
  input: {
    paidAmount?: string | number
    statusCode?: string
    paidAt?: Date | null
    dueDate?: Date
    amount?: string | number
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeInstallment.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
}

// --- Payments ---------------------------------------------------------------

export interface PaymentWriteInput {
  campusId?: string | null
  studentId: string
  invoiceId?: string | null
  installmentId?: string | null
  guardianId?: string | null
  paymentNumber: string
  receiptNumber?: string | null
  paymentDate: Date
  currencyCode?: string
  amount: string | number
  methodCode?: string
  referenceNumber?: string | null
  bankName?: string | null
  chequeNumber?: string | null
  chequeDate?: Date | null
  cashAccountId?: string | null
  collectedByProfileId?: string | null
  notes?: string | null
}

export async function listPayments(
  tenantId: string,
  filters: {
    studentId?: string
    invoiceId?: string
    methodCode?: string
    statusCode?: string
    from?: Date
    to?: Date
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
  client: PrismaClientLike = prisma,
) {
  const where = {
    ...alive(tenantId),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.invoiceId ? { invoiceId: filters.invoiceId } : {}),
    ...(filters.methodCode ? { methodCode: filters.methodCode } : {}),
    ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
    ...(filters.from || filters.to
      ? {
          paymentDate: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
    ...(filters.search
      ? {
          OR: [
            {
              paymentNumber: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              receiptNumber: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
            {
              referenceNumber: {
                contains: filters.search,
                mode: 'insensitive' as const,
              },
            },
          ],
        }
      : {}),
  }
  const [rows, total] = await Promise.all([
    client.schoolStudentPayment.findMany({
      where,
      orderBy: { paymentDate: 'desc' },
      skip: page.skip ?? 0,
      take: page.take ?? 50,
    }),
    client.schoolStudentPayment.count({ where }),
  ])
  return { rows, total }
}

export function findPaymentById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentPayment.findFirst({
    where: { id, ...alive(tenantId) },
  })
}

export function createPayment(
  tenantId: string,
  input: PaymentWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentPayment.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updatePayment(
  tenantId: string,
  id: string,
  input: {
    statusCode?: string
    receiptNumber?: string | null
    finReceiptId?: string | null
    journalEntryId?: string | null
    receiptPath?: string | null
    notifiedAt?: Date | null
    notes?: string | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolStudentPayment.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findPaymentById(tenantId, id, client)
}

export function sumConfirmedPaymentsForInvoice(
  tenantId: string,
  invoiceId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentPayment.aggregate({
    where: { ...alive(tenantId), invoiceId, statusCode: 'confirmed' },
    _sum: { amount: true },
  })
}

export function sumPaymentsByMethod(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentPayment.groupBy({
    by: ['methodCode'],
    where: {
      ...alive(tenantId),
      statusCode: 'confirmed',
      paymentDate: { gte: from, lte: to },
    },
    _sum: { amount: true },
    _count: { _all: true },
  })
}

export function sumPaymentsByDate(
  tenantId: string,
  from: Date,
  to: Date,
  client: PrismaClientLike = prisma,
) {
  return client.schoolStudentPayment.groupBy({
    by: ['paymentDate'],
    where: {
      ...alive(tenantId),
      statusCode: 'confirmed',
      paymentDate: { gte: from, lte: to },
    },
    _sum: { amount: true },
    orderBy: { paymentDate: 'asc' },
  })
}

// --- Refunds ----------------------------------------------------------------

export interface RefundWriteInput {
  studentId: string
  invoiceId?: string | null
  paymentId?: string | null
  refundNumber: string
  refundDate: Date
  currencyCode?: string
  amount: string | number
  reasonCode?: string | null
  reason?: string | null
  methodCode?: string
}

export function listRefunds(
  tenantId: string,
  filters: {
    studentId?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeRefund.findMany({
    where: {
      ...alive(tenantId),
      ...(filters.studentId ? { studentId: filters.studentId } : {}),
      ...(filters.statusCode ? { statusCode: filters.statusCode } : {}),
      ...(filters.from || filters.to
        ? {
            refundDate: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
    },
    orderBy: { refundDate: 'desc' },
    take: 500,
  })
}

export function findRefundById(
  tenantId: string,
  id: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeRefund.findFirst({ where: { id, ...alive(tenantId) } })
}

export function createRefund(
  tenantId: string,
  input: RefundWriteInput,
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeRefund.create({
    data: { tenantId, ...input, ...auditCreate(actorId) },
  })
}

export async function updateRefund(
  tenantId: string,
  id: string,
  input: {
    statusCode?: string
    approvalRequestId?: string | null
    approvedByProfileId?: string | null
    approvedAt?: Date | null
    journalEntryId?: string | null
    processedAt?: Date | null
  },
  actorId: string | null,
  client: PrismaClientLike = prisma,
) {
  const result = await client.schoolFeeRefund.updateMany({
    where: { id, ...alive(tenantId) },
    data: { ...definedOnly(input), updatedBy: actorId },
  })
  if (result.count === 0) return null
  return findRefundById(tenantId, id, client)
}

export function sumRefundsForInvoice(
  tenantId: string,
  invoiceId: string,
  client: PrismaClientLike = prisma,
) {
  return client.schoolFeeRefund.aggregate({
    where: { ...alive(tenantId), invoiceId, statusCode: 'processed' },
    _sum: { amount: true },
  })
}
