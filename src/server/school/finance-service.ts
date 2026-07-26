import { ConflictError, ValidationError } from '#/server/auth/errors'
import { prisma } from '#/server/db/client'
import { nextDocumentNumber } from '#/server/inventory/document-number-service'
import * as admissionsRepo from '#/server/repos/school-admissions-repo'
import * as billingRepo from '#/server/repos/school-billing-repo'
import * as feeRepo from '#/server/repos/school-fee-repo'
import * as setupRepo from '#/server/repos/school-setup-repo'
import * as studentRepo from '#/server/repos/school-student-repo'
import {
  bucketAging,
  buildInstallmentPlan,
  buildInvoice,
  computePenalty,
  resolvePaymentStatus,
  round2,
} from '#/server/school/fee-engine'
import type {
  DiscountSpec,
  FeeLineSpec,
  ScholarshipSpec,
} from '#/server/school/fee-engine'
import {
  daysBetween,
  serializeRecord,
  serializeRecords,
  startOfUtcDay,
  toNumber,
} from '#/server/school/school-dto'
import type { JsonInput } from '#/server/school/school-dto'
import {
  assertFound,
  resolveSchoolScope,
  schoolAudit,
} from '#/server/school/school-guards'
import type { CurrentUserContext } from '#/types/auth'

// School finance service: fee setup, invoice generation, collections, refunds,
// and the collection/aging reports.
//
// Business rules enforced here:
//   - one open invoice per (student, academic year, term) — re-running the
//     generator skips students already billed
//   - discounts and scholarships are applied by the fee engine, never free-typed
//   - partial payment is supported; payment status is always derived
//   - a payment cannot exceed the invoice balance
//   - refunds may not exceed what was actually collected
//   - late fees come from the configured penalty rules
//
// The GL side stays in Finance: `finInvoiceId` / `journalEntryId` are stamped by
// the finance adapter, this service never posts to the ledger itself.

// --- Fee setup --------------------------------------------------------------

export async function listFeeCategories(
  _context: CurrentUserContext,
  tenantId: string,
  options: { includeInactive?: boolean } = {},
) {
  return serializeRecords(await feeRepo.listFeeCategories(tenantId, options))
}

export async function createFeeCategory(
  context: CurrentUserContext,
  tenantId: string,
  input: feeRepo.FeeCategoryWriteInput,
) {
  const created = await feeRepo.createFeeCategory(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_fee_category',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateFeeCategory(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<feeRepo.FeeCategoryWriteInput>,
) {
  const updated = assertFound(
    await feeRepo.updateFeeCategory(tenantId, id, input, context.profileId),
    'Fee category not found.',
  )
  return serializeRecord(updated)
}

export async function deleteFeeCategory(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const inUse = await prisma.schoolFeeStructureLine.count({
    where: { tenantId, feeCategoryId: id, deletedAt: null },
  })
  if (inUse > 0) {
    throw new ConflictError('This category is used by a fee structure.')
  }

  await feeRepo.softDeleteFeeCategory(tenantId, id, context.profileId)
  return { id }
}

export async function listFeeStructures(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    academicYearId?: string
    gradeLevelId?: string
    campusId?: string
  } = {},
) {
  const structures = await feeRepo.listFeeStructures(tenantId, filters)
  const lines = await Promise.all(
    structures.map((structure) =>
      feeRepo.listFeeStructureLines(tenantId, structure.id),
    ),
  )

  return structures.map((structure, index) => ({
    ...serializeRecord(structure),
    lines: serializeRecords(lines[index]),
  }))
}

export async function createFeeStructure(
  context: CurrentUserContext,
  tenantId: string,
  input: feeRepo.FeeStructureWriteInput,
) {
  const created = await feeRepo.createFeeStructure(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_fee_structure',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateFeeStructure(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<feeRepo.FeeStructureWriteInput> & { statusCode?: string },
) {
  const updated = assertFound(
    await feeRepo.updateFeeStructure(tenantId, id, input, context.profileId),
    'Fee structure not found.',
  )
  return serializeRecord(updated)
}

// The header total is always the sum of its lines — recomputed after any change.
async function refreshStructureTotal(
  tenantId: string,
  feeStructureId: string,
  actorId: string | null,
) {
  const sum = await feeRepo.sumFeeStructureLines(tenantId, feeStructureId)
  await feeRepo.updateFeeStructure(
    tenantId,
    feeStructureId,
    { totalAmount: toNumber(sum._sum.amount) },
    actorId,
  )
}

export async function addFeeStructureLine(
  context: CurrentUserContext,
  tenantId: string,
  input: feeRepo.FeeStructureLineWriteInput,
) {
  assertFound(
    await feeRepo.findFeeStructureById(tenantId, input.feeStructureId),
    'Fee structure not found.',
  )
  assertFound(
    await feeRepo.findFeeCategoryById(tenantId, input.feeCategoryId),
    'Fee category not found.',
  )
  if (toNumber(input.amount) < 0) {
    throw new ValidationError('Fee amount cannot be negative.')
  }

  const line = await feeRepo.createFeeStructureLine(
    tenantId,
    input,
    context.profileId,
  )
  await refreshStructureTotal(tenantId, input.feeStructureId, context.profileId)
  return serializeRecord(line)
}

export async function updateFeeStructureLine(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<feeRepo.FeeStructureLineWriteInput>,
) {
  const line = await prisma.schoolFeeStructureLine.findFirst({
    where: { id, tenantId, deletedAt: null },
    select: { feeStructureId: true },
  })
  if (!line) throw new ValidationError('Fee line not found.')

  await feeRepo.updateFeeStructureLine(tenantId, id, input, context.profileId)
  await refreshStructureTotal(tenantId, line.feeStructureId, context.profileId)
  return { id }
}

export async function deleteFeeStructureLine(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const line = await prisma.schoolFeeStructureLine.findFirst({
    where: { id, tenantId, deletedAt: null },
    select: { feeStructureId: true },
  })
  if (!line) throw new ValidationError('Fee line not found.')

  await feeRepo.softDeleteFeeStructureLine(tenantId, id, context.profileId)
  await refreshStructureTotal(tenantId, line.feeStructureId, context.profileId)
  return { id }
}

// --- Discount, penalty, scholarship setup -----------------------------------

export async function listDiscountRules(
  _context: CurrentUserContext,
  tenantId: string,
  options: { includeInactive?: boolean } = {},
) {
  return serializeRecords(await feeRepo.listDiscountRules(tenantId, options))
}

export type DiscountRuleInput = Omit<
  feeRepo.DiscountRuleWriteInput,
  'conditionJson'
> & { conditionJson?: Record<string, unknown> }

export async function createDiscountRule(
  context: CurrentUserContext,
  tenantId: string,
  input: DiscountRuleInput,
) {
  const created = await feeRepo.createDiscountRule(
    tenantId,
    { ...input, conditionJson: input.conditionJson as JsonInput | undefined },
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_discount_rule',
    created.id,
    { code: created.code },
  )
  return serializeRecord(created)
}

export async function updateDiscountRule(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<DiscountRuleInput>,
) {
  const updated = assertFound(
    await feeRepo.updateDiscountRule(
      tenantId,
      id,
      { ...input, conditionJson: input.conditionJson as JsonInput | undefined },
      context.profileId,
    ),
    'Discount rule not found.',
  )
  return serializeRecord(updated)
}

export async function deleteDiscountRule(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await feeRepo.softDeleteDiscountRule(tenantId, id, context.profileId)
  return { id }
}

export async function listPenaltyRules(
  _context: CurrentUserContext,
  tenantId: string,
  options: { includeInactive?: boolean } = {},
) {
  return serializeRecords(await feeRepo.listPenaltyRules(tenantId, options))
}

export async function createPenaltyRule(
  context: CurrentUserContext,
  tenantId: string,
  input: feeRepo.PenaltyRuleWriteInput,
) {
  const created = await feeRepo.createPenaltyRule(
    tenantId,
    input,
    context.profileId,
  )
  return serializeRecord(created)
}

export async function updatePenaltyRule(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: Partial<feeRepo.PenaltyRuleWriteInput>,
) {
  const updated = assertFound(
    await feeRepo.updatePenaltyRule(tenantId, id, input, context.profileId),
    'Penalty rule not found.',
  )
  return serializeRecord(updated)
}

export async function deletePenaltyRule(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  await feeRepo.softDeletePenaltyRule(tenantId, id, context.profileId)
  return { id }
}

export async function listScholarships(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    studentId?: string
    statusCode?: string
    academicYearId?: string
  } = {},
) {
  return serializeRecords(await feeRepo.listScholarships(tenantId, filters))
}

export async function createScholarship(
  context: CurrentUserContext,
  tenantId: string,
  input: feeRepo.ScholarshipWriteInput,
) {
  const created = await feeRepo.createScholarship(
    tenantId,
    input,
    context.profileId,
  )
  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_scholarship',
    created.id,
    { code: created.code, studentId: created.studentId },
  )
  return serializeRecord(created)
}

// Scholarships require approval before they can reduce an invoice.
export async function decideScholarship(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: { decision: 'approved' | 'rejected'; reason?: string | null },
) {
  const existing = assertFound(
    await feeRepo.findScholarshipById(tenantId, id),
    'Scholarship not found.',
  )
  if (existing.statusCode !== 'pending') {
    throw new ConflictError('This scholarship has already been decided.')
  }

  const updated = assertFound(
    await feeRepo.updateScholarship(
      tenantId,
      id,
      {
        statusCode: input.decision,
        approvedByProfileId: context.profileId,
        approvedAt: new Date(),
        rejectionReason: input.decision === 'rejected' ? input.reason : null,
      },
      context.profileId,
    ),
    'Scholarship not found.',
  )

  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_scholarship',
    id,
    { decision: input.decision },
  )
  return serializeRecord(updated)
}

// --- Invoice generation -----------------------------------------------------

function toDiscountSpecs(
  rules: Array<{
    id: string
    code: string
    name: string
    valueType: string
    valueAmount: unknown
    maxAmount: unknown
    appliesToCategoryId: string | null
    priority: number
    isStackable: boolean
  }>,
): Array<DiscountSpec> {
  return rules.map((rule) => ({
    id: rule.id,
    code: rule.code,
    name: rule.name,
    valueType: rule.valueType === 'fixed' ? 'fixed' : 'percentage',
    valueAmount: toNumber(rule.valueAmount as never),
    maxAmount:
      rule.maxAmount === null ? null : toNumber(rule.maxAmount as never),
    appliesToCategoryId: rule.appliesToCategoryId,
    priority: rule.priority,
    isStackable: rule.isStackable,
  }))
}

export interface GenerateInvoiceInput {
  studentId: string
  academicYearId?: string
  termId?: string | null
  feeStructureId?: string
  invoiceDate?: Date
  dueDate?: Date
  applyDiscounts?: boolean
  applyScholarships?: boolean
  installmentCount?: number
}

// Builds one student invoice from the applicable fee structure, applying
// discounts and approved scholarships through the fee engine.
export async function generateInvoice(
  context: CurrentUserContext,
  tenantId: string,
  input: GenerateInvoiceInput,
) {
  const student = assertFound(
    await studentRepo.findStudentById(tenantId, input.studentId),
    'Student not found.',
  )
  const scope = await resolveSchoolScope(tenantId, {
    academicYearId: input.academicYearId,
    termId: input.termId ?? undefined,
    campusId: student.campusId,
  })
  const termId = input.termId === undefined ? scope.termId : input.termId

  const existing = await billingRepo.findExistingInvoiceForPeriod(
    tenantId,
    input.studentId,
    scope.academicYearId,
    termId,
  )
  if (existing) {
    throw new ConflictError(
      `This student is already invoiced for that period (${existing.invoiceNumber}).`,
    )
  }

  const enrollment = await admissionsRepo.findCurrentEnrollment(
    tenantId,
    input.studentId,
  )
  const gradeLevelId = enrollment?.gradeLevelId ?? null

  const structure = input.feeStructureId
    ? await feeRepo.findFeeStructureById(tenantId, input.feeStructureId)
    : gradeLevelId
      ? await feeRepo.findApplicableFeeStructure(
          tenantId,
          scope.academicYearId,
          gradeLevelId,
        )
      : null
  if (!structure) {
    throw new ValidationError(
      'No fee structure applies to this student. Configure one first.',
    )
  }

  const structureLines = await feeRepo.listFeeStructureLines(
    tenantId,
    structure.id,
  )
  const scopedLines = structureLines.filter(
    (line) => line.termId === null || line.termId === termId,
  )
  if (scopedLines.length === 0) {
    throw new ValidationError('The fee structure has no lines for that period.')
  }

  const categories = await feeRepo.listFeeCategories(tenantId, {
    includeInactive: true,
  })
  const categoryById = new Map(categories.map((row) => [row.id, row]))

  const invoiceDate = startOfUtcDay(input.invoiceDate ?? new Date())
  const feeLines: Array<FeeLineSpec> = scopedLines.map((line) => {
    const category = categoryById.get(line.feeCategoryId)
    return {
      feeCategoryId: line.feeCategoryId,
      feeStructureLineId: line.id,
      description: category?.name ?? 'Fee',
      amount: toNumber(line.amount),
      quantity: 1,
      isTaxable: category?.isTaxable ?? false,
      taxRateId: category?.taxRateId ?? null,
      revenueAccountId: category?.revenueAccountId ?? null,
      displayOrder: line.displayOrder,
    }
  })

  const [discountRules, scholarships] = await Promise.all([
    input.applyDiscounts === false
      ? Promise.resolve([])
      : feeRepo.listApplicableDiscountRules(
          tenantId,
          invoiceDate,
          gradeLevelId,
        ),
    input.applyScholarships === false
      ? Promise.resolve([])
      : feeRepo.listActiveScholarshipsForStudent(
          tenantId,
          input.studentId,
          invoiceDate,
        ),
  ])

  const scholarshipSpecs: Array<ScholarshipSpec> = scholarships.map((row) => ({
    id: row.id,
    code: row.code,
    valueType: row.valueType === 'fixed' ? 'fixed' : 'percentage',
    valueAmount: toNumber(row.valueAmount),
    maxAmount: row.maxAmount === null ? null : toNumber(row.maxAmount),
    appliesToCategoryId: row.appliesToCategoryId,
  }))

  const totals = buildInvoice(
    feeLines,
    toDiscountSpecs(discountRules),
    scholarshipSpecs,
  )

  const dueDate = startOfUtcDay(
    input.dueDate ?? new Date(invoiceDate.getTime() + 14 * 24 * 60 * 60 * 1000),
  )

  const invoice = await prisma.$transaction(async (tx) => {
    const invoiceNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_INVOICE',
    })

    const created = await billingRepo.createInvoice(
      tenantId,
      {
        campusId: student.campusId,
        academicYearId: scope.academicYearId,
        termId,
        studentId: input.studentId,
        enrollmentId: enrollment?.id ?? null,
        gradeLevelId,
        sectionId: enrollment?.sectionId ?? null,
        feeStructureId: structure.id,
        invoiceNumber,
        invoiceDate,
        dueDate,
        currencyCode: structure.currencyCode,
        subtotalAmount: totals.subtotalAmount,
        discountAmount: totals.discountAmount,
        scholarshipAmount: totals.scholarshipAmount,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,
        balanceAmount: totals.totalAmount,
        statusCode: 'issued',
        paymentStatus: 'unpaid',
      },
      context.profileId,
      tx,
    )

    await billingRepo.createInvoiceItems(
      tenantId,
      totals.lines.map((line) => ({ ...line, invoiceId: created.id })),
      tx,
    )

    // An installment plan is optional; without it the whole balance is due once.
    const installmentCount =
      input.installmentCount ?? structure.installmentCount
    if (installmentCount > 1) {
      const plan = buildInstallmentPlan(
        totals.totalAmount,
        installmentCount,
        dueDate,
        structure.dueDayOfMonth,
      )
      await billingRepo.createInstallments(
        tenantId,
        plan.map((row) => ({
          studentId: input.studentId,
          invoiceId: created.id,
          feeStructureId: structure.id,
          sequence: row.sequence,
          dueDate: row.dueDate,
          amount: row.amount,
        })),
        context.profileId,
        tx,
      )
    }

    return created
  })

  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_student_invoice',
    invoice.id,
    {
      invoiceNumber: invoice.invoiceNumber,
      totalAmount: totals.totalAmount,
      discounts: totals.appliedDiscountCodes,
      scholarships: totals.appliedScholarshipCodes,
    },
  )

  return serializeRecord(invoice)
}

// Bills a whole section/grade in one pass. Students already invoiced for the
// period are skipped rather than failing the batch.
export async function generateInvoiceBatch(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    sectionId?: string
    gradeLevelId?: string
    academicYearId?: string
    termId?: string | null
    invoiceDate?: Date
    dueDate?: Date
  },
) {
  const scope = await resolveSchoolScope(tenantId, {
    academicYearId: input.academicYearId,
    termId: input.termId ?? undefined,
  })
  const enrollments = await admissionsRepo.listEnrollments(tenantId, {
    academicYearId: scope.academicYearId,
    statusCode: 'active',
    ...(input.sectionId ? { sectionId: input.sectionId } : {}),
  })

  const targets = input.gradeLevelId
    ? enrollments.filter((row) => row.gradeLevelId === input.gradeLevelId)
    : enrollments

  const created: Array<string> = []
  const skipped: Array<{ studentId: string; reason: string }> = []

  for (const enrollment of targets) {
    try {
      const invoice = await generateInvoice(context, tenantId, {
        studentId: enrollment.studentId,
        academicYearId: scope.academicYearId,
        termId: input.termId === undefined ? scope.termId : input.termId,
        invoiceDate: input.invoiceDate,
        dueDate: input.dueDate,
      })
      created.push(invoice.id)
    } catch (error) {
      skipped.push({
        studentId: enrollment.studentId,
        reason: error instanceof Error ? error.message : 'Unknown error',
      })
    }
  }

  return { created: created.length, skipped }
}

export async function listInvoices(
  _context: CurrentUserContext,
  tenantId: string,
  filters: billingRepo.InvoiceFilters = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await billingRepo.listInvoices(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function getInvoice(
  _context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const invoice = assertFound(
    await billingRepo.findInvoiceById(tenantId, id),
    'Invoice not found.',
  )
  const [items, payments, installments, student] = await Promise.all([
    billingRepo.listInvoiceItems(tenantId, id),
    billingRepo.listPayments(tenantId, { invoiceId: id }, { take: 100 }),
    billingRepo.listInstallments(tenantId, { invoiceId: id }),
    studentRepo.findStudentById(tenantId, invoice.studentId),
  ])

  return {
    invoice: serializeRecord(invoice),
    items: serializeRecords(items),
    payments: serializeRecords(payments.rows),
    installments: serializeRecords(installments),
    student: student ? serializeRecord(student) : null,
  }
}

export async function cancelInvoice(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  reason: string,
) {
  const invoice = assertFound(
    await billingRepo.findInvoiceById(tenantId, id),
    'Invoice not found.',
  )
  if (toNumber(invoice.paidAmount) > 0) {
    throw new ConflictError(
      'This invoice has payments against it. Refund them before cancelling.',
    )
  }

  const updated = assertFound(
    await billingRepo.updateInvoice(
      tenantId,
      id,
      {
        statusCode: 'cancelled',
        paymentStatus: 'unpaid',
        cancelledAt: new Date(),
        notes: reason,
      },
      context.profileId,
    ),
    'Invoice not found.',
  )

  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_student_invoice',
    id,
    { cancelled: true, reason },
  )
  return serializeRecord(updated)
}

// --- Payments ---------------------------------------------------------------

export interface CollectPaymentInput {
  studentId: string
  invoiceId?: string | null
  installmentId?: string | null
  guardianId?: string | null
  paymentDate?: Date
  amount: number
  methodCode?: string
  referenceNumber?: string | null
  bankName?: string | null
  chequeNumber?: string | null
  chequeDate?: Date | null
  cashAccountId?: string | null
  notes?: string | null
}

// Records a receipt and re-derives the invoice's paid/balance/status in the same
// transaction, so the header can never disagree with its payments.
export async function collectPayment(
  context: CurrentUserContext,
  tenantId: string,
  input: CollectPaymentInput,
) {
  if (input.amount <= 0) {
    throw new ValidationError('Payment amount must be greater than zero.')
  }

  const student = assertFound(
    await studentRepo.findStudentById(tenantId, input.studentId),
    'Student not found.',
  )

  const invoice = input.invoiceId
    ? assertFound(
        await billingRepo.findInvoiceById(tenantId, input.invoiceId),
        'Invoice not found.',
      )
    : null

  if (invoice) {
    if (invoice.statusCode === 'cancelled') {
      throw new ConflictError('This invoice is cancelled.')
    }
    const balance = toNumber(invoice.balanceAmount)
    if (round2(input.amount) > round2(balance)) {
      throw new ValidationError(
        `Payment ${input.amount} exceeds the outstanding balance of ${balance}.`,
      )
    }
  }

  const paymentDate = startOfUtcDay(input.paymentDate ?? new Date())

  const result = await prisma.$transaction(async (tx) => {
    const paymentNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_PAYMENT',
    })
    const receiptNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_PAYMENT',
      scope: 'receipt',
      prefix: 'RCPT',
    })

    const payment = await billingRepo.createPayment(
      tenantId,
      {
        campusId: student.campusId,
        studentId: input.studentId,
        invoiceId: input.invoiceId ?? null,
        installmentId: input.installmentId ?? null,
        guardianId: input.guardianId ?? null,
        paymentNumber,
        receiptNumber,
        paymentDate,
        currencyCode: invoice?.currencyCode ?? 'USD',
        amount: input.amount,
        methodCode: input.methodCode ?? 'cash',
        referenceNumber: input.referenceNumber ?? null,
        bankName: input.bankName ?? null,
        chequeNumber: input.chequeNumber ?? null,
        chequeDate: input.chequeDate ?? null,
        cashAccountId: input.cashAccountId ?? null,
        collectedByProfileId: context.profileId,
        notes: input.notes ?? null,
      },
      context.profileId,
      tx,
    )

    if (invoice) {
      const sum = await billingRepo.sumConfirmedPaymentsForInvoice(
        tenantId,
        invoice.id,
        tx,
      )
      const paidAmount = toNumber(sum._sum.amount)
      const totalAmount = toNumber(invoice.totalAmount)

      await billingRepo.updateInvoice(
        tenantId,
        invoice.id,
        {
          paidAmount,
          balanceAmount: round2(totalAmount - paidAmount),
          paymentStatus: resolvePaymentStatus(totalAmount, paidAmount),
          statusCode: 'issued',
        },
        context.profileId,
        tx,
      )
    }

    if (input.installmentId) {
      await billingRepo.updateInstallment(
        tenantId,
        input.installmentId,
        {
          paidAmount: input.amount,
          statusCode: 'paid',
          paidAt: new Date(),
        },
        context.profileId,
        tx,
      )
    }

    return payment
  })

  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_student_payment',
    result.id,
    {
      paymentNumber: result.paymentNumber,
      amount: input.amount,
      invoiceId: input.invoiceId ?? null,
    },
  )

  return serializeRecord(result)
}

export async function listPayments(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    studentId?: string
    invoiceId?: string
    methodCode?: string
    from?: Date
    to?: Date
    search?: string
  } = {},
  page: { skip?: number; take?: number } = {},
) {
  const result = await billingRepo.listPayments(tenantId, filters, page)
  return { rows: serializeRecords(result.rows), total: result.total }
}

export async function voidPayment(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  reason: string,
) {
  const payment = assertFound(
    await billingRepo.findPaymentById(tenantId, id),
    'Payment not found.',
  )
  if (payment.statusCode === 'voided') {
    throw new ConflictError('This payment is already voided.')
  }

  await prisma.$transaction(async (tx) => {
    await billingRepo.updatePayment(
      tenantId,
      id,
      { statusCode: 'voided', notes: reason },
      context.profileId,
      tx,
    )

    if (payment.invoiceId) {
      const invoice = await billingRepo.findInvoiceById(
        tenantId,
        payment.invoiceId,
        tx,
      )
      if (invoice) {
        const sum = await billingRepo.sumConfirmedPaymentsForInvoice(
          tenantId,
          invoice.id,
          tx,
        )
        const paidAmount = toNumber(sum._sum.amount)
        const totalAmount = toNumber(invoice.totalAmount)
        await billingRepo.updateInvoice(
          tenantId,
          invoice.id,
          {
            paidAmount,
            balanceAmount: round2(totalAmount - paidAmount),
            paymentStatus: resolvePaymentStatus(totalAmount, paidAmount),
          },
          context.profileId,
          tx,
        )
      }
    }
  })

  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_student_payment',
    id,
    { voided: true, reason },
  )
  return { id }
}

// --- Refunds ----------------------------------------------------------------

export async function listRefunds(
  _context: CurrentUserContext,
  tenantId: string,
  filters: {
    studentId?: string
    statusCode?: string
    from?: Date
    to?: Date
  } = {},
) {
  return serializeRecords(await billingRepo.listRefunds(tenantId, filters))
}

export async function requestRefund(
  context: CurrentUserContext,
  tenantId: string,
  input: {
    studentId: string
    invoiceId?: string | null
    paymentId?: string | null
    amount: number
    refundDate?: Date
    reasonCode?: string | null
    reason?: string | null
    methodCode?: string
  },
) {
  if (input.amount <= 0) {
    throw new ValidationError('Refund amount must be greater than zero.')
  }

  // A refund can never exceed what was actually collected, net of prior refunds.
  if (input.invoiceId) {
    const invoice = assertFound(
      await billingRepo.findInvoiceById(tenantId, input.invoiceId),
      'Invoice not found.',
    )
    const refundable = round2(
      toNumber(invoice.paidAmount) - toNumber(invoice.refundedAmount),
    )
    if (round2(input.amount) > refundable) {
      throw new ValidationError(
        `Refund ${input.amount} exceeds the refundable amount of ${refundable}.`,
      )
    }
  }

  const refund = await prisma.$transaction(async (tx) => {
    const refundNumber = await nextDocumentNumber(tx, {
      tenantId,
      documentType: 'SCHOOL_REFUND',
    })

    return billingRepo.createRefund(
      tenantId,
      {
        studentId: input.studentId,
        invoiceId: input.invoiceId ?? null,
        paymentId: input.paymentId ?? null,
        refundNumber,
        refundDate: startOfUtcDay(input.refundDate ?? new Date()),
        amount: input.amount,
        reasonCode: input.reasonCode ?? null,
        reason: input.reason ?? null,
        methodCode: input.methodCode ?? 'bank_transfer',
      },
      context.profileId,
      tx,
    )
  })

  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_fee_refund',
    refund.id,
    { refundNumber: refund.refundNumber, amount: input.amount },
  )
  return serializeRecord(refund)
}

export async function decideRefund(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
  input: { decision: 'approved' | 'rejected'; reason?: string | null },
) {
  const refund = assertFound(
    await billingRepo.findRefundById(tenantId, id),
    'Refund not found.',
  )
  if (refund.statusCode !== 'pending') {
    throw new ConflictError('This refund has already been decided.')
  }

  const updated = assertFound(
    await billingRepo.updateRefund(
      tenantId,
      id,
      {
        statusCode: input.decision,
        approvedByProfileId: context.profileId,
        approvedAt: new Date(),
      },
      context.profileId,
    ),
    'Refund not found.',
  )

  await schoolAudit(
    context,
    tenantId,
    'school.finance.manage',
    'school_fee_refund',
    id,
    { decision: input.decision },
  )
  return serializeRecord(updated)
}

// Marks an approved refund as paid out and rolls the amount into the invoice.
export async function processRefund(
  context: CurrentUserContext,
  tenantId: string,
  id: string,
) {
  const refund = assertFound(
    await billingRepo.findRefundById(tenantId, id),
    'Refund not found.',
  )
  if (refund.statusCode !== 'approved') {
    throw new ConflictError('Only an approved refund can be processed.')
  }

  await prisma.$transaction(async (tx) => {
    await billingRepo.updateRefund(
      tenantId,
      id,
      { statusCode: 'processed', processedAt: new Date() },
      context.profileId,
      tx,
    )

    if (refund.invoiceId) {
      const invoice = await billingRepo.findInvoiceById(
        tenantId,
        refund.invoiceId,
        tx,
      )
      if (invoice) {
        const sum = await billingRepo.sumRefundsForInvoice(
          tenantId,
          invoice.id,
          tx,
        )
        const refunded = toNumber(sum._sum.amount)
        await billingRepo.updateInvoice(
          tenantId,
          invoice.id,
          { refundedAmount: refunded },
          context.profileId,
          tx,
        )
      }
    }
  })

  return { id, statusCode: 'processed' }
}

// --- Penalties --------------------------------------------------------------

// Applies the configured automatic late fees to every overdue invoice. Safe to
// re-run: the penalty amount is recomputed, not accumulated.
export async function applyLateFees(
  context: CurrentUserContext,
  tenantId: string,
  asOf: Date = new Date(),
) {
  const [rules, overdue] = await Promise.all([
    feeRepo.listAutomaticPenaltyRules(tenantId),
    billingRepo.listOverdueInvoices(tenantId, startOfUtcDay(asOf)),
  ])
  if (rules.length === 0 || overdue.length === 0) {
    return { charged: 0, totalPenalty: 0 }
  }

  let charged = 0
  let totalPenalty = 0

  for (const invoice of overdue) {
    const daysOverdue = daysBetween(invoice.dueDate, asOf)
    const balance = toNumber(invoice.balanceAmount)

    const penalty = rules.reduce((total, rule) => {
      return (
        total +
        computePenalty(balance, daysOverdue, {
          graceDays: rule.graceDays,
          valueType: rule.valueType === 'percentage' ? 'percentage' : 'fixed',
          valueAmount: toNumber(rule.valueAmount),
          chargeFrequency: rule.chargeFrequency as
            | 'once'
            | 'daily'
            | 'weekly'
            | 'monthly',
          maxAmount: rule.maxAmount === null ? null : toNumber(rule.maxAmount),
        })
      )
    }, 0)

    if (penalty <= 0 || round2(penalty) === toNumber(invoice.penaltyAmount)) {
      continue
    }

    const previousPenalty = toNumber(invoice.penaltyAmount)
    const newTotal = round2(
      toNumber(invoice.totalAmount) - previousPenalty + penalty,
    )
    const paidAmount = toNumber(invoice.paidAmount)

    await billingRepo.updateInvoice(
      tenantId,
      invoice.id,
      {
        penaltyAmount: round2(penalty),
        totalAmount: newTotal,
        balanceAmount: round2(newTotal - paidAmount),
        paymentStatus: resolvePaymentStatus(newTotal, paidAmount),
      },
      context.profileId,
    )

    charged += 1
    totalPenalty = round2(totalPenalty + penalty)
  }

  if (charged > 0) {
    await schoolAudit(
      context,
      tenantId,
      'school.finance.manage',
      'school_fee_penalty_rule',
      tenantId,
      { invoicesCharged: charged, totalPenalty },
    )
  }

  return { charged, totalPenalty }
}

// --- Reporting --------------------------------------------------------------

export async function getFeeDashboard(
  _context: CurrentUserContext,
  tenantId: string,
  filters: { academicYearId?: string } = {},
) {
  const scope = await resolveSchoolScope(tenantId, filters)
  const now = new Date()
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  )

  const [totals, byStatus, byGrade, byMethod, byDate, overdue, grades] =
    await Promise.all([
      billingRepo.sumInvoiceTotals(tenantId, {
        academicYearId: scope.academicYearId,
      }),
      billingRepo.sumInvoicesByPaymentStatus(tenantId, {
        academicYearId: scope.academicYearId,
      }),
      billingRepo.sumInvoicesByGrade(tenantId, scope.academicYearId),
      billingRepo.sumPaymentsByMethod(tenantId, monthStart, now),
      billingRepo.sumPaymentsByDate(tenantId, monthStart, now),
      billingRepo.listOverdueInvoices(tenantId, startOfUtcDay(now)),
      setupRepo.listGradeLevels(tenantId),
    ])

  const gradeNameById = new Map(grades.map((grade) => [grade.id, grade.name]))
  const aging = bucketAging(
    overdue.map((invoice) => ({
      balanceAmount: toNumber(invoice.balanceAmount),
      daysOverdue: daysBetween(invoice.dueDate, now),
    })),
  )

  const billed = toNumber(totals._sum.totalAmount)
  const collected = toNumber(totals._sum.paidAmount)

  return {
    academicYearId: scope.academicYearId,
    totals: {
      invoiceCount: totals._count._all,
      billed,
      collected,
      outstanding: toNumber(totals._sum.balanceAmount),
      discounts: toNumber(totals._sum.discountAmount),
      scholarships: toNumber(totals._sum.scholarshipAmount),
      penalties: toNumber(totals._sum.penaltyAmount),
      refunded: toNumber(totals._sum.refundedAmount),
      collectionPercent:
        billed === 0 ? 0 : Math.round((collected / billed) * 1000) / 10,
    },
    byPaymentStatus: byStatus.map((row) => ({
      paymentStatus: row.paymentStatus,
      count: row._count._all,
      billed: toNumber(row._sum.totalAmount),
      collected: toNumber(row._sum.paidAmount),
      outstanding: toNumber(row._sum.balanceAmount),
    })),
    byGrade: byGrade.map((row) => ({
      gradeLevelId: row.gradeLevelId,
      gradeName: row.gradeLevelId
        ? (gradeNameById.get(row.gradeLevelId) ?? 'Unassigned')
        : 'Unassigned',
      billed: toNumber(row._sum.totalAmount),
      collected: toNumber(row._sum.paidAmount),
      outstanding: toNumber(row._sum.balanceAmount),
    })),
    collectionsByMethod: byMethod.map((row) => ({
      methodCode: row.methodCode,
      count: row._count._all,
      amount: toNumber(row._sum.amount),
    })),
    collectionsByDate: byDate.map((row) => ({
      date: row.paymentDate.toISOString().slice(0, 10),
      amount: toNumber(row._sum.amount),
    })),
    aging,
    overdueCount: overdue.length,
  }
}

export async function getAgingReport(
  _context: CurrentUserContext,
  tenantId: string,
  asOf: Date = new Date(),
) {
  const overdue = await billingRepo.listOverdueInvoices(
    tenantId,
    startOfUtcDay(asOf),
  )
  const studentIds = [...new Set(overdue.map((invoice) => invoice.studentId))]
  const students =
    studentIds.length === 0
      ? []
      : await prisma.schoolStudent.findMany({
          where: { tenantId, id: { in: studentIds } },
          select: {
            id: true,
            studentCode: true,
            firstName: true,
            lastName: true,
            currentSectionId: true,
          },
        })
  const studentById = new Map(students.map((student) => [student.id, student]))

  const rows = overdue.map((invoice) => {
    const student = studentById.get(invoice.studentId)
    const daysOverdue = daysBetween(invoice.dueDate, asOf)

    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      studentId: invoice.studentId,
      studentCode: student?.studentCode ?? '',
      studentName: student
        ? `${student.firstName} ${student.lastName}`
        : 'Unknown',
      sectionId: student?.currentSectionId ?? null,
      dueDate: invoice.dueDate.toISOString(),
      daysOverdue,
      totalAmount: toNumber(invoice.totalAmount),
      paidAmount: toNumber(invoice.paidAmount),
      balanceAmount: toNumber(invoice.balanceAmount),
      currencyCode: invoice.currencyCode,
    }
  })

  return {
    asOf: asOf.toISOString(),
    rows,
    buckets: bucketAging(rows),
  }
}
