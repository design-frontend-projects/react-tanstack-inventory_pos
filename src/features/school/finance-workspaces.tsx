'use client'

import * as React from 'react'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import { SimpleLineChart } from '#/components/charts/simple-line-chart'
import type { DataTableColumn } from '#/components/data/data-table'
import { StatCard } from '#/components/data/stat-card'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { usePermissions } from '#/features/auth/use-permissions'
import {
  DateFilter,
  KpiRow,
  RecordDialog,
  SchoolCrudScreen,
  SchoolListScreen,
  SchoolScreen,
  SearchFilter,
  SelectFilter,
  StatusBadge,
  WorkspaceEmptyState,
  WorkspacePanel,
  errorMessage,
  formatDate,
  formatMoney,
  formatNumber,
  formatPercent,
  nameById,
  toDateInputValue,
  toOptions,
} from '#/features/school/school-ui'
import type { FormFieldSpec } from '#/features/school/school-ui'
import { useStudents } from '#/features/school/use-school-people'
import {
  useAgingReport,
  useDiscountRules,
  useFeeCategories,
  useFeeDashboard,
  useFeeStructures,
  usePenaltyRules,
  useScholarships,
  useSchoolFinanceMutations,
  useSchoolInvoice,
  useSchoolInvoices,
  useSchoolPayments,
  useSchoolRefunds,
} from '#/features/school/use-school-operations'
import { useSchoolReferenceData } from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// School finance screens: the collection dashboard, fee structures and their
// lines, discount/penalty rules, scholarships, invoices, payments, refunds, and
// the aging report.

const VIEW = ['school.finance.view']
const MANAGE = ['school.finance.manage']

const VALUE_TYPE_OPTIONS = [
  { value: 'percentage', label: 'Percentage' },
  { value: 'fixed', label: 'Fixed amount' },
]

const FREQUENCY_OPTIONS = [
  { value: 'once', label: 'Once' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'term', label: 'Per term' },
  { value: 'annual', label: 'Annual' },
]

const PAYMENT_METHOD_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'online', label: 'Online' },
  { value: 'wallet', label: 'Wallet' },
]

// --- Collection dashboard ---------------------------------------------------

export function SchoolFinanceDashboardScreen() {
  const dashboard = useFeeDashboard()
  const { applyLateFees } = useSchoolFinanceMutations()
  const { can } = usePermissions()
  const data = dashboard.data

  const collectionSeries = (data?.collectionsByDate ?? []).map((row) => ({
    date: row.date.slice(5),
    amount: row.amount,
  }))
  const gradeSeries = (data?.byGrade ?? []).map((row) => ({
    grade: row.gradeName,
    billed: row.billed,
    collected: row.collected,
  }))

  return (
    <SchoolScreen
      variant="hero"
      eyebrow="School finance"
      title="Fee collection at a glance."
      description="Billed, collected, and outstanding across the academic year, with the aging profile of everything overdue. Late fees are recomputed from the penalty rules rather than accumulated, so applying them twice is safe."
      viewPermissions={VIEW}
      actions={
        can(MANAGE) ? (
          <Button
            variant="outline"
            onClick={() => {
              void applyLateFees
                .mutateAsync({})
                .then((result) =>
                  notifySuccess(
                    `${result.charged} invoice(s) charged ${formatMoney(result.totalPenalty)}`,
                  ),
                )
                .catch((caught: unknown) => notifyError(errorMessage(caught)))
            }}
            disabled={applyLateFees.isPending}
          >
            {applyLateFees.isPending ? 'Applying…' : 'Apply late fees'}
          </Button>
        ) : null
      }
      metrics={[
        {
          label: 'Billed',
          value: dashboard.isLoading ? '—' : formatMoney(data?.totals.billed),
          hint: `${formatNumber(data?.totals.invoiceCount)} invoices`,
          tone: 'red',
        },
        {
          label: 'Collected',
          value: formatMoney(data?.totals.collected),
          hint: formatPercent(data?.totals.collectionPercent),
          tone: 'accent',
        },
        {
          label: 'Outstanding',
          value: formatMoney(data?.totals.outstanding),
          hint: `${formatNumber(data?.overdueCount)} overdue`,
          tone: 'neutral',
        },
      ]}
    >
      <WorkspacePanel
        eyebrow="Reductions"
        title="What came off the bill"
        description="Discounts, scholarships, penalties, and refunds for the year."
      >
        <KpiRow>
          <StatCard
            label="Discounts"
            value={formatMoney(data?.totals.discounts)}
            hint="Rule-driven reductions"
            tone="primary"
            isLoading={dashboard.isLoading}
          />
          <StatCard
            label="Scholarships"
            value={formatMoney(data?.totals.scholarships)}
            hint="Approved awards"
            tone="success"
            isLoading={dashboard.isLoading}
          />
          <StatCard
            label="Penalties"
            value={formatMoney(data?.totals.penalties)}
            hint="Late fees charged"
            tone="warning"
            isLoading={dashboard.isLoading}
          />
          <StatCard
            label="Refunded"
            value={formatMoney(data?.totals.refunded)}
            hint="Paid back"
            tone="danger"
            isLoading={dashboard.isLoading}
          />
        </KpiRow>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Aging"
        title="Overdue profile"
        description="How stale the outstanding balance is."
      >
        <KpiRow>
          <StatCard
            label="Current"
            value={formatMoney(data?.aging.current)}
            hint="Not yet overdue"
          />
          <StatCard
            label="1–30 days"
            value={formatMoney(data?.aging.days1To30)}
            hint="Recently overdue"
            tone="warning"
          />
          <StatCard
            label="31–60 days"
            value={formatMoney(data?.aging.days31To60)}
            hint="Chase these"
            tone="warning"
          />
          <StatCard
            label="Over 90 days"
            value={formatMoney(data?.aging.over90)}
            hint={`${formatMoney(data?.aging.days61To90)} at 61–90`}
            tone="danger"
          />
        </KpiRow>
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Trend"
        title="Collections this month"
        description="Receipts per day."
      >
        {collectionSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No receipts this month"
            description="Collections appear here as payments are recorded."
          />
        ) : (
          <SimpleLineChart
            data={collectionSeries}
            xKey="date"
            series={[{ key: 'amount', label: 'Collected' }]}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="By grade"
        title="Billed against collected"
        description="Where the shortfall sits."
      >
        {gradeSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="Nothing billed yet"
            description="Generate invoices to populate this."
          />
        ) : (
          <SimpleBarChart
            data={gradeSeries}
            xKey="grade"
            series={[
              { key: 'billed', label: 'Billed' },
              { key: 'collected', label: 'Collected' },
            ]}
            horizontal
            height={Math.max(240, gradeSeries.length * 36)}
          />
        )}
      </WorkspacePanel>

      <WorkspacePanel
        eyebrow="Methods"
        title="How families paid"
        description="Receipts by payment method this month."
      >
        {(data?.collectionsByMethod ?? []).length === 0 ? (
          <WorkspaceEmptyState
            title="No payments this month"
            description="Method mix appears once receipts exist."
          />
        ) : (
          <div className="flex flex-wrap gap-3">
            {(data?.collectionsByMethod ?? []).map((row) => (
              <div
                key={row.methodCode}
                className="rounded-xl border border-border bg-card px-4 py-3"
              >
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  {row.methodCode.replace(/_/g, ' ')}
                </p>
                <p className="text-lg font-semibold">
                  {formatMoney(row.amount)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatNumber(row.count)} receipts
                </p>
              </div>
            ))}
          </div>
        )}
      </WorkspacePanel>
    </SchoolScreen>
  )
}

// --- Fee structures ---------------------------------------------------------

type FeeStructureRow = NonNullable<
  ReturnType<typeof useFeeStructures>['data']
>[number]

type FeeStructureValues = {
  campusId: string | null
  academicYearId: string
  gradeLevelId: string | null
  code: string
  name: string
  currencyCode: string
  billingCycle: 'once' | 'monthly' | 'term' | 'annual'
  installmentCount: number
  dueDayOfMonth: number | null
  effectiveFrom: string | null
  effectiveTo: string | null
  isDefault: boolean
  isActive: boolean
}

export function FeeStructuresScreen() {
  const reference = useSchoolReferenceData()
  const [academicYearId, setAcademicYearId] = React.useState('')
  const [gradeLevelId, setGradeLevelId] = React.useState('')
  const query = useFeeStructures({
    academicYearId: academicYearId || undefined,
    gradeLevelId: gradeLevelId || undefined,
  })
  const { createFeeStructure, updateFeeStructure } = useSchoolFinanceMutations()
  const [linesFor, setLinesFor] = React.useState<string | null>(null)

  const rows = query.data ?? []
  const campuses = reference.data?.campuses ?? []
  const years = reference.data?.academicYears ?? []
  const grades = reference.data?.gradeLevels ?? []
  const currentYearId =
    years.find((year) => year.isCurrent)?.id ?? years.at(0)?.id ?? ''

  const columns: Array<DataTableColumn<FeeStructureRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Structure',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
      sortValue: (row) => row.name,
    },
    {
      id: 'grade',
      header: 'Grade',
      cell: (row) => nameById(grades, row.gradeLevelId, (grade) => grade.name),
    },
    { id: 'cycle', header: 'Cycle', cell: (row) => row.billingCycle },
    {
      id: 'installments',
      header: 'Instalments',
      align: 'end',
      cell: (row) => row.installmentCount,
    },
    {
      id: 'total',
      header: 'Total',
      align: 'end',
      cell: (row) => formatMoney(row.totalAmount, row.currencyCode),
      sortValue: (row) => Number(row.totalAmount),
    },
    {
      id: 'lines',
      header: 'Lines',
      align: 'end',
      cell: (row) => row.lines.length,
    },
    {
      id: 'default',
      header: 'Default',
      cell: (row) => (row.isDefault ? 'Yes' : 'No'),
    },
    {
      id: 'active',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
    {
      id: 'manage',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) => (
        <Button size="xs" variant="outline" onClick={() => setLinesFor(row.id)}>
          Lines
        </Button>
      ),
    },
  ]

  const fields: Array<FormFieldSpec<FeeStructureValues>> = [
    {
      key: 'academicYearId',
      label: 'Academic year',
      kind: 'select',
      required: true,
      options: toOptions(years, (year) => year.name),
    },
    {
      key: 'gradeLevelId',
      label: 'Grade level',
      kind: 'select',
      options: toOptions(grades, (grade) => grade.name),
      hint: 'Leave blank to apply to every grade.',
    },
    {
      key: 'campusId',
      label: 'Campus',
      kind: 'select',
      options: toOptions(campuses, (campus) => campus.name),
    },
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'currencyCode',
      label: 'Currency',
      kind: 'text',
      hint: 'Three-letter ISO code.',
    },
    {
      key: 'billingCycle',
      label: 'Billing cycle',
      kind: 'select',
      options: FREQUENCY_OPTIONS,
    },
    {
      key: 'installmentCount',
      label: 'Instalments',
      kind: 'number',
      min: 1,
      max: 24,
      hint: 'More than one splits the invoice into a payment plan.',
    },
    {
      key: 'dueDayOfMonth',
      label: 'Due day of month',
      kind: 'number',
      min: 1,
      max: 28,
    },
    { key: 'effectiveFrom', label: 'Effective from', kind: 'date' },
    { key: 'effectiveTo', label: 'Effective to', kind: 'date' },
    { key: 'isDefault', label: 'Default for the year', kind: 'checkbox' },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<FeeStructureRow, FeeStructureValues>
      eyebrow="School finance"
      title="Fee structures."
      description="A structure is the price list for a grade and year. The header total is always the sum of its lines — it is recomputed on every line change, never typed."
      entityLabel="fee structure"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Fee structures"
      panelDescription="Open Lines to price the individual fee categories."
      toolbar={
        <>
          <SelectFilter
            label="Academic year"
            value={academicYearId}
            onChange={setAcademicYearId}
            options={toOptions(years, (year) => year.name)}
            allLabel="All years"
          />
          <SelectFilter
            label="Grade"
            value={gradeLevelId}
            onChange={setGradeLevelId}
            options={toOptions(grades, (grade) => grade.name)}
            allLabel="All grades"
          />
        </>
      }
      metrics={[
        {
          label: 'Structures',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Active',
          value: String(rows.filter((row) => row.isActive).length),
          hint: 'Available for billing',
          tone: 'accent',
        },
        {
          label: 'Unpriced',
          value: String(rows.filter((row) => row.lines.length === 0).length),
          hint: 'No lines yet',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-fee-structures"
      fields={fields}
      emptyValues={{
        campusId: null,
        academicYearId: currentYearId,
        gradeLevelId: null,
        code: '',
        name: '',
        currencyCode: 'USD',
        billingCycle: 'term',
        installmentCount: 1,
        dueDayOfMonth: null,
        effectiveFrom: null,
        effectiveTo: null,
        isDefault: false,
        isActive: true,
      }}
      toFormValues={(row) => ({
        campusId: row.campusId,
        academicYearId: row.academicYearId,
        gradeLevelId: row.gradeLevelId,
        code: row.code,
        name: row.name,
        currencyCode: row.currencyCode,
        billingCycle: row.billingCycle as FeeStructureValues['billingCycle'],
        installmentCount: row.installmentCount,
        dueDayOfMonth: row.dueDayOfMonth,
        effectiveFrom: toDateInputValue(row.effectiveFrom),
        effectiveTo: toDateInputValue(row.effectiveTo),
        isDefault: row.isDefault,
        isActive: row.isActive,
      })}
      onCreate={(values) =>
        createFeeStructure.mutateAsync({
          input: {
            ...values,
            effectiveFrom: values.effectiveFrom
              ? new Date(values.effectiveFrom)
              : null,
            effectiveTo: values.effectiveTo
              ? new Date(values.effectiveTo)
              : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateFeeStructure.mutateAsync({
          id,
          input: {
            ...values,
            effectiveFrom: values.effectiveFrom
              ? new Date(values.effectiveFrom)
              : null,
            effectiveTo: values.effectiveTo
              ? new Date(values.effectiveTo)
              : null,
          },
        })
      }
      isSaving={createFeeStructure.isPending || updateFeeStructure.isPending}
    >
      <FeeStructureLinesDialog
        structure={rows.find((row) => row.id === linesFor) ?? null}
        onClose={() => setLinesFor(null)}
      />
    </SchoolCrudScreen>
  )
}

type FeeLineValues = {
  feeCategoryId: string
  termId: string | null
  amount: number
  frequencyCode: 'once' | 'monthly' | 'term' | 'annual'
  isMandatory: boolean
  isProrated: boolean
  dueOffsetDays: number
  displayOrder: number
}

function FeeStructureLinesDialog({
  structure,
  onClose,
}: {
  structure: FeeStructureRow | null
  onClose: () => void
}) {
  const categories = useFeeCategories()
  const reference = useSchoolReferenceData()
  const { addStructureLine, updateStructureLine, deleteStructureLine } =
    useSchoolFinanceMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState<FeeLineValues>({
    feeCategoryId: '',
    termId: null,
    amount: 0,
    frequencyCode: 'term',
    isMandatory: true,
    isProrated: false,
    dueOffsetDays: 0,
    displayOrder: 0,
  })

  const categoryRows = categories.data ?? []
  const terms = reference.data?.terms ?? []
  const lines = structure?.lines ?? []

  const submit = async () => {
    if (!structure) return
    setError(null)
    try {
      if (editingId) {
        await updateStructureLine.mutateAsync({ id: editingId, input: values })
        notifySuccess('Line updated')
      } else {
        await addStructureLine.mutateAsync({
          input: { ...values, feeStructureId: structure.id },
        })
        notifySuccess('Line added')
      }
      setFormOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <Dialog
      open={structure !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{structure?.name ?? 'Fee lines'}</DialogTitle>
          <DialogDescription>
            {structure
              ? `Total ${formatMoney(structure.totalAmount, structure.currencyCode)} across ${lines.length} line(s).`
              : ''}
          </DialogDescription>
        </DialogHeader>

        {canManage ? (
          <div className="flex justify-end">
            <Button
              size="sm"
              onClick={() => {
                setEditingId(null)
                setError(null)
                setValues({
                  feeCategoryId: categoryRows.at(0)?.id ?? '',
                  termId: null,
                  amount: 0,
                  frequencyCode: 'term',
                  isMandatory: true,
                  isProrated: false,
                  dueOffsetDays: 0,
                  displayOrder: lines.length,
                })
                setFormOpen(true)
              }}
            >
              Add line
            </Button>
          </div>
        ) : null}

        {lines.length === 0 ? (
          <WorkspaceEmptyState
            title="No lines yet"
            description="Price at least one fee category before billing against this structure."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2">Category</th>
                  <th className="py-2">Term</th>
                  <th className="py-2">Frequency</th>
                  <th className="py-2 text-right">Amount</th>
                  <th className="py-2">Mandatory</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.id} className="border-b border-border/60">
                    <td className="py-2 font-medium">
                      {nameById(
                        categoryRows,
                        line.feeCategoryId,
                        (category) => category.name,
                      )}
                    </td>
                    <td className="py-2">
                      {nameById(terms, line.termId, (term) => term.name)}
                    </td>
                    <td className="py-2">{line.frequencyCode}</td>
                    <td className="py-2 text-right">
                      {formatMoney(line.amount, structure?.currencyCode)}
                    </td>
                    <td className="py-2">{line.isMandatory ? 'Yes' : 'No'}</td>
                    <td className="py-2 text-right">
                      {canManage ? (
                        <div className="flex justify-end gap-1.5">
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => {
                              setEditingId(line.id)
                              setError(null)
                              setValues({
                                feeCategoryId: line.feeCategoryId,
                                termId: line.termId,
                                amount: Number(line.amount),
                                frequencyCode:
                                  line.frequencyCode as FeeLineValues['frequencyCode'],
                                isMandatory: line.isMandatory,
                                isProrated: line.isProrated,
                                dueOffsetDays: line.dueOffsetDays,
                                displayOrder: line.displayOrder,
                              })
                              setFormOpen(true)
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="xs"
                            variant="destructive"
                            onClick={() => {
                              void deleteStructureLine
                                .mutateAsync({ id: line.id })
                                .then(() => notifySuccess('Line removed'))
                                .catch((caught: unknown) =>
                                  notifyError(errorMessage(caught)),
                                )
                            }}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <RecordDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          title={editingId ? 'Edit fee line' : 'Add fee line'}
          fields={[
            {
              key: 'feeCategoryId',
              label: 'Fee category',
              kind: 'select',
              required: true,
              options: toOptions(categoryRows, (category) => category.name),
            },
            {
              key: 'termId',
              label: 'Term',
              kind: 'select',
              options: toOptions(terms, (term) => term.name),
              hint: 'Leave blank to charge in every term.',
            },
            { key: 'amount', label: 'Amount', kind: 'number', min: 0 },
            {
              key: 'frequencyCode',
              label: 'Frequency',
              kind: 'select',
              options: FREQUENCY_OPTIONS,
            },
            {
              key: 'dueOffsetDays',
              label: 'Due offset (days)',
              kind: 'number',
              min: 0,
              max: 365,
            },
            {
              key: 'displayOrder',
              label: 'Display order',
              kind: 'number',
              min: 0,
            },
            { key: 'isMandatory', label: 'Mandatory', kind: 'checkbox' },
            { key: 'isProrated', label: 'Prorated', kind: 'checkbox' },
          ]}
          values={values}
          onChange={setValues}
          onSubmit={submit}
          isPending={
            addStructureLine.isPending || updateStructureLine.isPending
          }
          error={error}
          submitLabel={editingId ? 'Save' : 'Add'}
        />
      </DialogContent>
    </Dialog>
  )
}

// --- Discount + penalty rules ------------------------------------------------

type DiscountRow = NonNullable<
  ReturnType<typeof useDiscountRules>['data']
>[number]

type DiscountValues = {
  code: string
  name: string
  discountType:
    | 'sibling'
    | 'staff'
    | 'early_payment'
    | 'merit'
    | 'need'
    | 'other'
  valueType: 'percentage' | 'fixed'
  valueAmount: number
  maxAmount: number | null
  appliesToCategoryId: string | null
  gradeLevelId: string | null
  minSiblings: number | null
  priority: number
  isStackable: boolean
  requiresApproval: boolean
  validFrom: string | null
  validTo: string | null
  isActive: boolean
}

export function DiscountRulesScreen() {
  const reference = useSchoolReferenceData()
  const categories = useFeeCategories()
  const query = useDiscountRules(true)
  const { createDiscountRule, updateDiscountRule, deleteDiscountRule } =
    useSchoolFinanceMutations()

  const rows = query.data ?? []
  const categoryRows = categories.data ?? []
  const grades = reference.data?.gradeLevels ?? []

  const columns: Array<DataTableColumn<DiscountRow>> = [
    {
      id: 'priority',
      header: 'Priority',
      align: 'end',
      cell: (row) => row.priority,
      sortValue: (row) => -row.priority,
    },
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Rule',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
    },
    { id: 'type', header: 'Type', cell: (row) => row.discountType },
    {
      id: 'value',
      header: 'Value',
      align: 'end',
      cell: (row) =>
        row.valueType === 'percentage'
          ? `${Number(row.valueAmount)}%`
          : formatMoney(row.valueAmount),
    },
    {
      id: 'cap',
      header: 'Cap',
      align: 'end',
      cell: (row) =>
        row.maxAmount === null ? '—' : formatMoney(row.maxAmount),
    },
    {
      id: 'category',
      header: 'Applies to',
      cell: (row) =>
        row.appliesToCategoryId
          ? nameById(
              categoryRows,
              row.appliesToCategoryId,
              (category) => category.name,
            )
          : 'Every line',
    },
    {
      id: 'stackable',
      header: 'Stackable',
      cell: (row) => (row.isStackable ? 'Yes' : 'No'),
    },
    {
      id: 'active',
      header: 'Status',
      cell: (row) => (
        <StatusBadge code={row.isActive ? 'active' : 'inactive'} />
      ),
    },
  ]

  const fields: Array<FormFieldSpec<DiscountValues>> = [
    { key: 'code', label: 'Code', kind: 'text', required: true },
    { key: 'name', label: 'Name', kind: 'text', required: true },
    {
      key: 'discountType',
      label: 'Type',
      kind: 'select',
      options: [
        { value: 'sibling', label: 'Sibling' },
        { value: 'staff', label: 'Staff child' },
        { value: 'early_payment', label: 'Early payment' },
        { value: 'merit', label: 'Merit' },
        { value: 'need', label: 'Need' },
        { value: 'other', label: 'Other' },
      ],
    },
    {
      key: 'valueType',
      label: 'Value type',
      kind: 'select',
      options: VALUE_TYPE_OPTIONS,
    },
    { key: 'valueAmount', label: 'Value', kind: 'number', min: 0 },
    { key: 'maxAmount', label: 'Maximum reduction', kind: 'number', min: 0 },
    {
      key: 'appliesToCategoryId',
      label: 'Fee category',
      kind: 'select',
      options: toOptions(categoryRows, (category) => category.name),
      hint: 'Leave blank to apply across every line.',
    },
    {
      key: 'gradeLevelId',
      label: 'Grade level',
      kind: 'select',
      options: toOptions(grades, (grade) => grade.name),
    },
    {
      key: 'minSiblings',
      label: 'Minimum siblings',
      kind: 'number',
      min: 0,
      max: 10,
    },
    {
      key: 'priority',
      label: 'Priority',
      kind: 'number',
      min: 0,
      max: 1000,
      hint: 'Higher priority is applied first.',
    },
    {
      key: 'isStackable',
      label: 'Stackable with other rules',
      kind: 'checkbox',
      hint: 'A non-stackable match closes the line to further discounting.',
    },
    { key: 'requiresApproval', label: 'Requires approval', kind: 'checkbox' },
    { key: 'validFrom', label: 'Valid from', kind: 'date' },
    { key: 'validTo', label: 'Valid to', kind: 'date' },
    { key: 'isActive', label: 'Active', kind: 'checkbox' },
  ]

  return (
    <SchoolCrudScreen<DiscountRow, DiscountValues>
      eyebrow="School finance"
      title="Discounts and late fees."
      description="Discounts apply in priority order. A non-stackable rule that matches closes that invoice line to any further discounting, so the order genuinely matters."
      entityLabel="discount rule"
      viewPermissions={VIEW}
      managePermissions={MANAGE}
      panelTitle="Discount rules"
      panelDescription="Highest priority first."
      metrics={[
        {
          label: 'Rules',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Including inactive',
          tone: 'red',
        },
        {
          label: 'Active',
          value: String(rows.filter((row) => row.isActive).length),
          hint: 'Applied at billing',
          tone: 'accent',
        },
        {
          label: 'Stackable',
          value: String(rows.filter((row) => row.isStackable).length),
          hint: 'Compound on the remainder',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      rowKey={(row) => row.id}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      exportFileName="school-discount-rules"
      fields={fields}
      emptyValues={{
        code: '',
        name: '',
        discountType: 'sibling',
        valueType: 'percentage',
        valueAmount: 0,
        maxAmount: null,
        appliesToCategoryId: null,
        gradeLevelId: null,
        minSiblings: null,
        priority: 0,
        isStackable: false,
        requiresApproval: false,
        validFrom: null,
        validTo: null,
        isActive: true,
      }}
      toFormValues={(row) => ({
        code: row.code,
        name: row.name,
        discountType: row.discountType as DiscountValues['discountType'],
        valueType: row.valueType as DiscountValues['valueType'],
        valueAmount: Number(row.valueAmount),
        maxAmount: row.maxAmount === null ? null : Number(row.maxAmount),
        appliesToCategoryId: row.appliesToCategoryId,
        gradeLevelId: row.gradeLevelId,
        minSiblings: row.minSiblings,
        priority: row.priority,
        isStackable: row.isStackable,
        requiresApproval: row.requiresApproval,
        validFrom: toDateInputValue(row.validFrom),
        validTo: toDateInputValue(row.validTo),
        isActive: row.isActive,
      })}
      onCreate={(values) =>
        createDiscountRule.mutateAsync({
          input: {
            ...values,
            validFrom: values.validFrom ? new Date(values.validFrom) : null,
            validTo: values.validTo ? new Date(values.validTo) : null,
          },
        })
      }
      onUpdate={(id, values) =>
        updateDiscountRule.mutateAsync({
          id,
          input: {
            ...values,
            validFrom: values.validFrom ? new Date(values.validFrom) : null,
            validTo: values.validTo ? new Date(values.validTo) : null,
          },
        })
      }
      onDelete={(row) => deleteDiscountRule.mutateAsync({ id: row.id })}
      isSaving={createDiscountRule.isPending || updateDiscountRule.isPending}
    >
      <PenaltyRulesPanel />
    </SchoolCrudScreen>
  )
}

type PenaltyValues = {
  code: string
  name: string
  appliesToCategoryId: string | null
  graceDays: number
  valueType: 'percentage' | 'fixed'
  valueAmount: number
  chargeFrequency: 'once' | 'daily' | 'weekly' | 'monthly'
  maxAmount: number | null
  isAutomatic: boolean
  isActive: boolean
}

function PenaltyRulesPanel() {
  const query = usePenaltyRules(true)
  const categories = useFeeCategories()
  const { createPenaltyRule, updatePenaltyRule, deletePenaltyRule } =
    useSchoolFinanceMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState<PenaltyValues>({
    code: '',
    name: '',
    appliesToCategoryId: null,
    graceDays: 0,
    valueType: 'fixed',
    valueAmount: 0,
    chargeFrequency: 'once',
    maxAmount: null,
    isAutomatic: true,
    isActive: true,
  })

  const rows = query.data ?? []
  const categoryRows = categories.data ?? []

  const submit = async () => {
    setError(null)
    try {
      if (editingId) {
        await updatePenaltyRule.mutateAsync({ id: editingId, input: values })
        notifySuccess('Penalty rule updated')
      } else {
        await createPenaltyRule.mutateAsync({ input: values })
        notifySuccess('Penalty rule created')
      }
      setFormOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  return (
    <WorkspacePanel
      eyebrow="Late fees"
      title="Penalty rules"
      description="Charged past the grace window. 'Once' charges a single fee; daily, weekly, and monthly accrue per period and are capped at the maximum."
    >
      {canManage ? (
        <div className="mb-3 flex justify-end">
          <Button
            size="sm"
            onClick={() => {
              setEditingId(null)
              setError(null)
              setValues({
                code: '',
                name: '',
                appliesToCategoryId: null,
                graceDays: 0,
                valueType: 'fixed',
                valueAmount: 0,
                chargeFrequency: 'once',
                maxAmount: null,
                isAutomatic: true,
                isActive: true,
              })
              setFormOpen(true)
            }}
          >
            Add penalty rule
          </Button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <WorkspaceEmptyState
          title="No penalty rules"
          description="Without a rule, overdue invoices are never charged a late fee."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2">Rule</th>
                <th className="py-2 text-right">Grace</th>
                <th className="py-2 text-right">Value</th>
                <th className="py-2">Frequency</th>
                <th className="py-2 text-right">Cap</th>
                <th className="py-2">Automatic</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border/60">
                  <td className="py-2">
                    <span className="font-medium">{row.name}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                      {row.code}
                    </span>
                  </td>
                  <td className="py-2 text-right">{row.graceDays} d</td>
                  <td className="py-2 text-right">
                    {row.valueType === 'percentage'
                      ? `${Number(row.valueAmount)}%`
                      : formatMoney(row.valueAmount)}
                  </td>
                  <td className="py-2">{row.chargeFrequency}</td>
                  <td className="py-2 text-right">
                    {row.maxAmount === null ? '—' : formatMoney(row.maxAmount)}
                  </td>
                  <td className="py-2">{row.isAutomatic ? 'Yes' : 'No'}</td>
                  <td className="py-2 text-right">
                    {canManage ? (
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            setEditingId(row.id)
                            setError(null)
                            setValues({
                              code: row.code,
                              name: row.name,
                              appliesToCategoryId: row.appliesToCategoryId,
                              graceDays: row.graceDays,
                              valueType:
                                row.valueType as PenaltyValues['valueType'],
                              valueAmount: Number(row.valueAmount),
                              chargeFrequency:
                                row.chargeFrequency as PenaltyValues['chargeFrequency'],
                              maxAmount:
                                row.maxAmount === null
                                  ? null
                                  : Number(row.maxAmount),
                              isAutomatic: row.isAutomatic,
                              isActive: row.isActive,
                            })
                            setFormOpen(true)
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          size="xs"
                          variant="destructive"
                          onClick={() => {
                            void deletePenaltyRule
                              .mutateAsync({ id: row.id })
                              .then(() => notifySuccess('Penalty rule removed'))
                              .catch((caught: unknown) =>
                                notifyError(errorMessage(caught)),
                              )
                          }}
                        >
                          Remove
                        </Button>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <RecordDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editingId ? 'Edit penalty rule' : 'Add penalty rule'}
        fields={[
          { key: 'code', label: 'Code', kind: 'text', required: true },
          { key: 'name', label: 'Name', kind: 'text', required: true },
          {
            key: 'appliesToCategoryId',
            label: 'Fee category',
            kind: 'select',
            options: toOptions(categoryRows, (category) => category.name),
          },
          {
            key: 'graceDays',
            label: 'Grace days',
            kind: 'number',
            min: 0,
            max: 365,
          },
          {
            key: 'valueType',
            label: 'Value type',
            kind: 'select',
            options: VALUE_TYPE_OPTIONS,
          },
          { key: 'valueAmount', label: 'Value', kind: 'number', min: 0 },
          {
            key: 'chargeFrequency',
            label: 'Charge frequency',
            kind: 'select',
            options: [
              { value: 'once', label: 'Once' },
              { value: 'daily', label: 'Daily' },
              { value: 'weekly', label: 'Weekly' },
              { value: 'monthly', label: 'Monthly' },
            ],
          },
          {
            key: 'maxAmount',
            label: 'Maximum penalty',
            kind: 'number',
            min: 0,
          },
          {
            key: 'isAutomatic',
            label: 'Apply automatically',
            kind: 'checkbox',
          },
          { key: 'isActive', label: 'Active', kind: 'checkbox' },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submit}
        isPending={createPenaltyRule.isPending || updatePenaltyRule.isPending}
        error={error}
        submitLabel={editingId ? 'Save' : 'Add'}
      />
    </WorkspacePanel>
  )
}

// --- Scholarships -----------------------------------------------------------

type ScholarshipRow = NonNullable<
  ReturnType<typeof useScholarships>['data']
>[number]

export function ScholarshipsScreen() {
  const categories = useFeeCategories()
  const students = useStudents({}, { take: 300 })
  const reference = useSchoolReferenceData()
  const [statusCode, setStatusCode] = React.useState('')
  const query = useScholarships({ statusCode: statusCode || undefined })
  const { createScholarship, decideScholarship } = useSchoolFinanceMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [createOpen, setCreateOpen] = React.useState(false)
  const [createError, setCreateError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState({
    studentId: null as string | null,
    academicYearId: null as string | null,
    code: '',
    name: '',
    scholarshipType: 'merit' as
      | 'merit'
      | 'need'
      | 'sports'
      | 'staff'
      | 'sponsor'
      | 'other',
    sponsorName: null as string | null,
    valueType: 'percentage' as 'percentage' | 'fixed',
    valueAmount: 0,
    maxAmount: null as number | null,
    appliesToCategoryId: null as string | null,
    validFrom: null as string | null,
    validTo: null as string | null,
    notes: null as string | null,
  })

  const rows = query.data ?? []
  const categoryRows = categories.data ?? []
  const studentRows = students.data?.rows ?? []
  const years = reference.data?.academicYears ?? []

  const studentLabel = (id: string | null) => {
    if (!id) return 'Unassigned'
    const row = studentRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const submitCreate = async () => {
    setCreateError(null)
    try {
      await createScholarship.mutateAsync({
        input: {
          ...values,
          validFrom: values.validFrom ? new Date(values.validFrom) : null,
          validTo: values.validTo ? new Date(values.validTo) : null,
        },
      })
      notifySuccess('Scholarship recorded — awaiting approval')
      setCreateOpen(false)
    } catch (caught) {
      setCreateError(errorMessage(caught))
    }
  }

  const decide = (id: string, decision: 'approved' | 'rejected') => {
    void decideScholarship
      .mutateAsync({ id, input: { decision, reason: null } })
      .then(() => notifySuccess(`Scholarship ${decision}`))
      .catch((caught: unknown) => notifyError(errorMessage(caught)))
  }

  const columns: Array<DataTableColumn<ScholarshipRow>> = [
    {
      id: 'code',
      header: 'Code',
      cell: (row) => <span className="font-mono text-xs">{row.code}</span>,
    },
    {
      id: 'name',
      header: 'Award',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.name}</span>,
    },
    {
      id: 'student',
      header: 'Student',
      cell: (row) => studentLabel(row.studentId),
    },
    { id: 'type', header: 'Type', cell: (row) => row.scholarshipType },
    {
      id: 'sponsor',
      header: 'Sponsor',
      cell: (row) => row.sponsorName ?? '—',
      defaultHidden: true,
    },
    {
      id: 'value',
      header: 'Value',
      align: 'end',
      cell: (row) =>
        row.valueType === 'percentage'
          ? `${Number(row.valueAmount)}%`
          : formatMoney(row.valueAmount),
    },
    {
      id: 'category',
      header: 'Applies to',
      cell: (row) =>
        row.appliesToCategoryId
          ? nameById(
              categoryRows,
              row.appliesToCategoryId,
              (category) => category.name,
            )
          : 'Every line',
    },
    {
      id: 'validity',
      header: 'Valid',
      cell: (row) =>
        `${formatDate(row.validFrom)} → ${formatDate(row.validTo)}`,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage && row.statusCode === 'pending' ? (
          <div className="flex justify-end gap-1.5">
            <Button size="xs" onClick={() => decide(row.id, 'approved')}>
              Approve
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => decide(row.id, 'rejected')}
            >
              Reject
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="School finance"
      title="Scholarships and awards."
      description="An award only reduces an invoice once it is approved — a pending scholarship is ignored by the billing engine, which is the point of the approval step."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setCreateError(null)
              setCreateOpen(true)
            }}
          >
            Record scholarship
          </Button>
        ) : null
      }
      panelTitle="Scholarships"
      panelDescription="Pending awards need a decision before they take effect."
      toolbar={
        <SelectFilter
          label="Status"
          value={statusCode}
          onChange={setStatusCode}
          options={[
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
          ]}
          allLabel="All statuses"
        />
      }
      metrics={[
        {
          label: 'Awards',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Awaiting approval',
          value: String(
            rows.filter((row) => row.statusCode === 'pending').length,
          ),
          hint: 'Not yet reducing bills',
          tone: 'accent',
        },
        {
          label: 'Approved',
          value: String(
            rows.filter((row) => row.statusCode === 'approved').length,
          ),
          hint: 'Applied at billing',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No scholarships"
      emptyDescription="Record an award to see it here."
      exportFileName="school-scholarships"
    >
      <RecordDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Record scholarship"
        description="Created as pending; it reduces invoices only once approved."
        fields={[
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            span: 2,
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.studentCode} — ${row.firstName} ${row.lastName}`,
            })),
            hint: 'Leave blank for a general award.',
          },
          { key: 'code', label: 'Code', kind: 'text', required: true },
          { key: 'name', label: 'Name', kind: 'text', required: true },
          {
            key: 'scholarshipType',
            label: 'Type',
            kind: 'select',
            options: [
              { value: 'merit', label: 'Merit' },
              { value: 'need', label: 'Need' },
              { value: 'sports', label: 'Sports' },
              { value: 'staff', label: 'Staff child' },
              { value: 'sponsor', label: 'Sponsored' },
              { value: 'other', label: 'Other' },
            ],
          },
          { key: 'sponsorName', label: 'Sponsor', kind: 'text' },
          {
            key: 'valueType',
            label: 'Value type',
            kind: 'select',
            options: VALUE_TYPE_OPTIONS,
          },
          { key: 'valueAmount', label: 'Value', kind: 'number', min: 0 },
          { key: 'maxAmount', label: 'Maximum award', kind: 'number', min: 0 },
          {
            key: 'appliesToCategoryId',
            label: 'Fee category',
            kind: 'select',
            options: toOptions(categoryRows, (category) => category.name),
          },
          {
            key: 'academicYearId',
            label: 'Academic year',
            kind: 'select',
            options: toOptions(years, (year) => year.name),
          },
          { key: 'validFrom', label: 'Valid from', kind: 'date' },
          { key: 'validTo', label: 'Valid to', kind: 'date' },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submitCreate}
        isPending={createScholarship.isPending}
        error={createError}
        submitLabel="Record"
      />
    </SchoolListScreen>
  )
}

// --- Invoices ---------------------------------------------------------------

type InvoiceRow = NonNullable<
  ReturnType<typeof useSchoolInvoices>['data']
>['rows'][number]

export function SchoolInvoicesScreen() {
  const reference = useSchoolReferenceData()
  const students = useStudents({}, { take: 300 })
  const [paymentStatus, setPaymentStatus] = React.useState('')
  const [sectionId, setSectionId] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useSchoolInvoices(
    {
      paymentStatus: paymentStatus || undefined,
      sectionId: sectionId || undefined,
      search: search || undefined,
    },
    { take: 100 },
  )
  const { generateInvoice, generateInvoiceBatch, cancelInvoice } =
    useSchoolFinanceMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [detailFor, setDetailFor] = React.useState<string | null>(null)
  const [singleOpen, setSingleOpen] = React.useState(false)
  const [batchOpen, setBatchOpen] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [singleValues, setSingleValues] = React.useState({
    studentId: '',
    termId: null as string | null,
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: '',
    applyDiscounts: true,
    applyScholarships: true,
  })
  const [batchValues, setBatchValues] = React.useState({
    sectionId: null as string | null,
    gradeLevelId: null as string | null,
    termId: null as string | null,
    invoiceDate: new Date().toISOString().slice(0, 10),
    dueDate: '',
  })

  const rows = query.data?.rows ?? []
  const sections = reference.data?.sections ?? []
  const grades = reference.data?.gradeLevels ?? []
  const terms = reference.data?.terms ?? []
  const studentRows = students.data?.rows ?? []

  const studentLabel = (id: string) => {
    const row = studentRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const submitSingle = async () => {
    setError(null)
    try {
      await generateInvoice.mutateAsync({
        input: {
          ...singleValues,
          invoiceDate: new Date(singleValues.invoiceDate),
          dueDate: singleValues.dueDate
            ? new Date(singleValues.dueDate)
            : undefined,
        },
      })
      notifySuccess('Invoice generated')
      setSingleOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const submitBatch = async () => {
    setError(null)
    try {
      const result = await generateInvoiceBatch.mutateAsync({
        input: {
          // The batch filters are optional-not-nullable server side, so an
          // unselected dropdown has to become `undefined` rather than `null`.
          sectionId: batchValues.sectionId ?? undefined,
          gradeLevelId: batchValues.gradeLevelId ?? undefined,
          termId: batchValues.termId,
          invoiceDate: new Date(batchValues.invoiceDate),
          dueDate: batchValues.dueDate
            ? new Date(batchValues.dueDate)
            : undefined,
        },
      })
      notifySuccess(
        `${result.created} invoice(s) created, ${result.skipped.length} skipped`,
      )
      setBatchOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<InvoiceRow>> = [
    {
      id: 'number',
      header: 'Invoice',
      alwaysVisible: true,
      cell: (row) => (
        <button
          type="button"
          className="font-mono text-xs underline-offset-2 hover:underline"
          onClick={() => setDetailFor(row.id)}
        >
          {row.invoiceNumber}
        </button>
      ),
    },
    {
      id: 'student',
      header: 'Student',
      cell: (row) => (
        <span className="font-medium">{studentLabel(row.studentId)}</span>
      ),
    },
    {
      id: 'issued',
      header: 'Issued',
      cell: (row) => formatDate(row.invoiceDate),
      defaultHidden: true,
    },
    {
      id: 'due',
      header: 'Due',
      cell: (row) => formatDate(row.dueDate),
      sortValue: (row) => formatDate(row.dueDate),
    },
    {
      id: 'total',
      header: 'Total',
      align: 'end',
      cell: (row) => formatMoney(row.totalAmount, row.currencyCode),
      sortValue: (row) => Number(row.totalAmount),
    },
    {
      id: 'paid',
      header: 'Paid',
      align: 'end',
      cell: (row) => formatMoney(row.paidAmount, row.currencyCode),
    },
    {
      id: 'balance',
      header: 'Balance',
      align: 'end',
      cell: (row) => (
        <span
          className={Number(row.balanceAmount) > 0 ? 'text-destructive' : ''}
        >
          {formatMoney(row.balanceAmount, row.currencyCode)}
        </span>
      ),
      sortValue: (row) => Number(row.balanceAmount),
    },
    {
      id: 'payment',
      header: 'Payment',
      cell: (row) => <StatusBadge code={row.paymentStatus} />,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
      defaultHidden: true,
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage &&
        row.statusCode !== 'cancelled' &&
        Number(row.paidAmount) === 0 ? (
          <Button
            size="xs"
            variant="destructive"
            onClick={() => {
              const reason = window.prompt('Reason for cancelling', '')
              if (reason === null || reason.trim().length < 3) return
              void cancelInvoice
                .mutateAsync({ id: row.id, input: { reason } })
                .then(() => notifySuccess('Invoice cancelled'))
                .catch((caught: unknown) => notifyError(errorMessage(caught)))
            }}
          >
            Cancel
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="School finance"
      title="Student invoices."
      description="One open invoice per student, year, and term — re-running the batch skips anyone already billed rather than double-charging them. Cancelling is blocked once a payment exists."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <div className="flex gap-2">
            <Button
              onClick={() => {
                setSingleValues((current) => ({
                  ...current,
                  studentId: studentRows.at(0)?.id ?? '',
                }))
                setError(null)
                setSingleOpen(true)
              }}
            >
              Invoice a student
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setError(null)
                setBatchOpen(true)
              }}
            >
              Bill a section
            </Button>
          </div>
        ) : null
      }
      panelTitle="Invoices"
      panelDescription="Click an invoice number to open it."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Invoice number"
          />
          <SelectFilter
            label="Payment"
            value={paymentStatus}
            onChange={setPaymentStatus}
            options={[
              { value: 'unpaid', label: 'Unpaid' },
              { value: 'partial', label: 'Part paid' },
              { value: 'paid', label: 'Paid' },
              { value: 'overpaid', label: 'Overpaid' },
            ]}
            allLabel="Any"
          />
          <SelectFilter
            label="Section"
            value={sectionId}
            onChange={setSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="All sections"
          />
        </>
      }
      metrics={[
        {
          label: 'Invoices',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Outstanding',
          value: formatMoney(
            rows.reduce((total, row) => total + Number(row.balanceAmount), 0),
          ),
          hint: 'On this page',
          tone: 'accent',
        },
        {
          label: 'Fully paid',
          value: String(
            rows.filter((row) => row.paymentStatus === 'paid').length,
          ),
          hint: 'Settled',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No invoices"
      emptyDescription="Generate one for a student, or bill a whole section."
      exportFileName="school-invoices"
    >
      <InvoiceDetailDialog
        invoiceId={detailFor}
        onClose={() => setDetailFor(null)}
      />

      <RecordDialog
        open={singleOpen}
        onOpenChange={setSingleOpen}
        title="Invoice a student"
        description="The applicable fee structure is resolved from the student's grade."
        fields={[
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            required: true,
            span: 2,
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.studentCode} — ${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'termId',
            label: 'Term',
            kind: 'select',
            options: toOptions(terms, (term) => term.name),
          },
          {
            key: 'invoiceDate',
            label: 'Invoice date',
            kind: 'date',
            required: true,
          },
          {
            key: 'dueDate',
            label: 'Due date',
            kind: 'date',
            hint: 'Defaults to 14 days after the invoice date.',
          },
          { key: 'applyDiscounts', label: 'Apply discounts', kind: 'checkbox' },
          {
            key: 'applyScholarships',
            label: 'Apply scholarships',
            kind: 'checkbox',
          },
        ]}
        values={singleValues}
        onChange={setSingleValues}
        onSubmit={submitSingle}
        isPending={generateInvoice.isPending}
        error={error}
        submitLabel="Generate"
      />

      <RecordDialog
        open={batchOpen}
        onOpenChange={setBatchOpen}
        title="Bill a section"
        description="Students already invoiced for the period are skipped, not failed."
        fields={[
          {
            key: 'sectionId',
            label: 'Section',
            kind: 'select',
            options: toOptions(sections, (section) => section.name),
          },
          {
            key: 'gradeLevelId',
            label: 'Grade level',
            kind: 'select',
            options: toOptions(grades, (grade) => grade.name),
          },
          {
            key: 'termId',
            label: 'Term',
            kind: 'select',
            options: toOptions(terms, (term) => term.name),
          },
          {
            key: 'invoiceDate',
            label: 'Invoice date',
            kind: 'date',
            required: true,
          },
          { key: 'dueDate', label: 'Due date', kind: 'date' },
        ]}
        values={batchValues}
        onChange={setBatchValues}
        onSubmit={submitBatch}
        isPending={generateInvoiceBatch.isPending}
        error={error}
        submitLabel="Bill"
      />
    </SchoolListScreen>
  )
}

function InvoiceDetailDialog({
  invoiceId,
  onClose,
}: {
  invoiceId: string | null
  onClose: () => void
}) {
  const detail = useSchoolInvoice(invoiceId)
  const categories = useFeeCategories(true)

  const invoice = detail.data?.invoice
  const items = detail.data?.items ?? []
  const payments = detail.data?.payments ?? []
  const installments = detail.data?.installments ?? []
  const student = detail.data?.student
  const categoryRows = categories.data ?? []
  const currency = invoice?.currencyCode

  return (
    <Dialog
      open={invoiceId !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{invoice?.invoiceNumber ?? 'Invoice'}</DialogTitle>
          <DialogDescription>
            {student
              ? `${student.firstName} ${student.lastName} · due ${formatDate(invoice?.dueDate)}`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {detail.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading invoice…</p>
        ) : invoice ? (
          <div className="space-y-4">
            <KpiRow>
              <StatCard
                label="Total"
                value={formatMoney(invoice.totalAmount, currency)}
                hint={`Subtotal ${formatMoney(invoice.subtotalAmount, currency)}`}
              />
              <StatCard
                label="Paid"
                value={formatMoney(invoice.paidAmount, currency)}
                hint={invoice.paymentStatus}
                tone="success"
              />
              <StatCard
                label="Balance"
                value={formatMoney(invoice.balanceAmount, currency)}
                hint="Outstanding"
                tone={Number(invoice.balanceAmount) > 0 ? 'danger' : 'neutral'}
              />
              <StatCard
                label="Reductions"
                value={formatMoney(
                  Number(invoice.discountAmount) +
                    Number(invoice.scholarshipAmount),
                  currency,
                )}
                hint={`Penalty ${formatMoney(invoice.penaltyAmount, currency)}`}
              />
            </KpiRow>

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Lines
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="py-2">Description</th>
                      <th className="py-2">Category</th>
                      <th className="py-2 text-right">Unit</th>
                      <th className="py-2 text-right">Discount</th>
                      <th className="py-2 text-right">Tax</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id} className="border-b border-border/60">
                        <td className="py-2 font-medium">{item.description}</td>
                        <td className="py-2">
                          {nameById(
                            categoryRows,
                            item.feeCategoryId,
                            (category) => category.name,
                          )}
                        </td>
                        <td className="py-2 text-right">
                          {formatMoney(item.unitAmount, currency)}
                        </td>
                        <td className="py-2 text-right">
                          {formatMoney(item.discountAmount, currency)}
                        </td>
                        <td className="py-2 text-right">
                          {formatMoney(item.taxAmount, currency)}
                        </td>
                        <td className="py-2 text-right font-medium">
                          {formatMoney(item.lineTotal, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {installments.length > 0 ? (
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Instalment plan
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {installments.map((row) => (
                    <li
                      key={row.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <span>
                        #{row.sequence} · due {formatDate(row.dueDate)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatMoney(row.amount, currency)} ·{' '}
                        {formatMoney(row.paidAmount, currency)} paid ·{' '}
                        {row.statusCode}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Receipts
              </h3>
              {payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No payment recorded against this invoice.
                </p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {payments.map((row) => (
                    <li
                      key={row.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2"
                    >
                      <span className="font-mono text-xs">
                        {row.paymentNumber}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatDate(row.paymentDate)} ·{' '}
                        {formatMoney(row.amount, currency)} · {row.methodCode} ·{' '}
                        {row.statusCode}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

// --- Payments ---------------------------------------------------------------

type PaymentRow = NonNullable<
  ReturnType<typeof useSchoolPayments>['data']
>['rows'][number]

export function SchoolPaymentsScreen() {
  const students = useStudents({}, { take: 300 })
  const [methodCode, setMethodCode] = React.useState('')
  const [from, setFrom] = React.useState('')
  const [to, setTo] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useSchoolPayments(
    {
      methodCode: methodCode || undefined,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
      search: search || undefined,
    },
    { take: 100 },
  )
  const unpaid = useSchoolInvoices({ paymentStatus: 'unpaid' }, { take: 200 })
  const partial = useSchoolInvoices({ paymentStatus: 'partial' }, { take: 200 })
  const { collectPayment, voidPayment } = useSchoolFinanceMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [collectOpen, setCollectOpen] = React.useState(false)
  const [collectError, setCollectError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState({
    studentId: '',
    invoiceId: null as string | null,
    paymentDate: new Date().toISOString().slice(0, 10),
    amount: 0,
    methodCode: 'cash' as
      | 'cash'
      | 'card'
      | 'bank_transfer'
      | 'cheque'
      | 'online'
      | 'wallet',
    referenceNumber: null as string | null,
    bankName: null as string | null,
    chequeNumber: null as string | null,
    notes: null as string | null,
  })

  const rows = query.data?.rows ?? []
  const studentRows = students.data?.rows ?? []
  const openInvoices = [
    ...(unpaid.data?.rows ?? []),
    ...(partial.data?.rows ?? []),
  ]

  const studentLabel = (id: string) => {
    const row = studentRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const selectedInvoice = openInvoices.find(
    (row) => row.id === values.invoiceId,
  )

  const submitCollect = async () => {
    setCollectError(null)
    try {
      await collectPayment.mutateAsync({
        input: {
          ...values,
          paymentDate: new Date(values.paymentDate),
        },
      })
      notifySuccess('Payment recorded')
      setCollectOpen(false)
    } catch (caught) {
      setCollectError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<PaymentRow>> = [
    {
      id: 'number',
      header: 'Receipt',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-mono text-xs">
          {row.receiptNumber ?? row.paymentNumber}
        </span>
      ),
    },
    {
      id: 'student',
      header: 'Student',
      cell: (row) => (
        <span className="font-medium">{studentLabel(row.studentId)}</span>
      ),
    },
    {
      id: 'date',
      header: 'Date',
      cell: (row) => formatDate(row.paymentDate),
      sortValue: (row) => formatDate(row.paymentDate),
    },
    {
      id: 'amount',
      header: 'Amount',
      align: 'end',
      cell: (row) => formatMoney(row.amount, row.currencyCode),
      sortValue: (row) => Number(row.amount),
    },
    { id: 'method', header: 'Method', cell: (row) => row.methodCode },
    {
      id: 'reference',
      header: 'Reference',
      cell: (row) => row.referenceNumber ?? '—',
      defaultHidden: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) =>
        canManage && row.statusCode !== 'voided' ? (
          <Button
            size="xs"
            variant="destructive"
            onClick={() => {
              const reason = window.prompt('Reason for voiding', '')
              if (reason === null || reason.trim().length < 3) return
              void voidPayment
                .mutateAsync({ id: row.id, input: { reason } })
                .then(() => notifySuccess('Payment voided'))
                .catch((caught: unknown) => notifyError(errorMessage(caught)))
            }}
          >
            Void
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="School finance"
      title="Collect fees."
      description="Partial payment is supported; a payment above the invoice balance is rejected. Voiding a receipt re-derives the invoice's paid, balance, and status in the same transaction."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setValues((current) => ({
                ...current,
                studentId: studentRows.at(0)?.id ?? '',
                invoiceId: null,
                amount: 0,
              }))
              setCollectError(null)
              setCollectOpen(true)
            }}
          >
            Collect payment
          </Button>
        ) : null
      }
      panelTitle="Receipts"
      panelDescription="Every payment taken, newest first."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Receipt or reference"
          />
          <SelectFilter
            label="Method"
            value={methodCode}
            onChange={setMethodCode}
            options={PAYMENT_METHOD_OPTIONS}
            allLabel="Any method"
          />
          <DateFilter label="From" value={from} onChange={setFrom} />
          <DateFilter label="To" value={to} onChange={setTo} />
        </>
      }
      metrics={[
        {
          label: 'Receipts',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Collected',
          value: formatMoney(
            rows
              .filter((row) => row.statusCode !== 'voided')
              .reduce((total, row) => total + Number(row.amount), 0),
          ),
          hint: 'On this page',
          tone: 'accent',
        },
        {
          label: 'Open invoices',
          value: formatNumber(openInvoices.length),
          hint: 'Unpaid or part paid',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No payments"
      emptyDescription="Collect a payment to see the receipt here."
      exportFileName="school-payments"
    >
      <RecordDialog
        open={collectOpen}
        onOpenChange={setCollectOpen}
        title="Collect payment"
        description={
          selectedInvoice
            ? `Outstanding on ${selectedInvoice.invoiceNumber}: ${formatMoney(selectedInvoice.balanceAmount, selectedInvoice.currencyCode)}`
            : 'Choose an invoice to settle, or leave blank for an on-account payment.'
        }
        fields={[
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            required: true,
            span: 2,
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.studentCode} — ${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'invoiceId',
            label: 'Invoice',
            kind: 'select',
            span: 2,
            options: openInvoices
              .filter(
                (row) =>
                  !values.studentId || row.studentId === values.studentId,
              )
              .map((row) => ({
                value: row.id,
                label: `${row.invoiceNumber} — ${formatMoney(row.balanceAmount, row.currencyCode)} due`,
              })),
          },
          {
            key: 'paymentDate',
            label: 'Payment date',
            kind: 'date',
            required: true,
          },
          {
            key: 'amount',
            label: 'Amount',
            kind: 'number',
            required: true,
            min: 0,
          },
          {
            key: 'methodCode',
            label: 'Method',
            kind: 'select',
            options: PAYMENT_METHOD_OPTIONS,
          },
          { key: 'referenceNumber', label: 'Reference', kind: 'text' },
          { key: 'bankName', label: 'Bank', kind: 'text' },
          { key: 'chequeNumber', label: 'Cheque number', kind: 'text' },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submitCollect}
        isPending={collectPayment.isPending}
        error={collectError}
        submitLabel="Collect"
      />
    </SchoolListScreen>
  )
}

// --- Refunds ----------------------------------------------------------------

type RefundRow = NonNullable<
  ReturnType<typeof useSchoolRefunds>['data']
>[number]

export function SchoolRefundsScreen() {
  const students = useStudents({}, { take: 300 })
  const [statusCode, setStatusCode] = React.useState('')
  const query = useSchoolRefunds({ statusCode: statusCode || undefined })
  const paidInvoices = useSchoolInvoices(
    { paymentStatus: 'paid' },
    { take: 200 },
  )
  const { requestRefund, decideRefund, processRefund } =
    useSchoolFinanceMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [requestOpen, setRequestOpen] = React.useState(false)
  const [requestError, setRequestError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState({
    studentId: '',
    invoiceId: null as string | null,
    amount: 0,
    refundDate: new Date().toISOString().slice(0, 10),
    reasonCode: null as string | null,
    reason: null as string | null,
    methodCode: 'bank_transfer' as
      | 'cash'
      | 'bank_transfer'
      | 'cheque'
      | 'credit',
  })

  const rows = query.data ?? []
  const studentRows = students.data?.rows ?? []
  const invoiceRows = paidInvoices.data?.rows ?? []

  const studentLabel = (id: string) => {
    const row = studentRows.find((candidate) => candidate.id === id)
    return row ? `${row.firstName} ${row.lastName}` : '—'
  }

  const submitRequest = async () => {
    setRequestError(null)
    try {
      await requestRefund.mutateAsync({
        input: { ...values, refundDate: new Date(values.refundDate) },
      })
      notifySuccess('Refund requested')
      setRequestOpen(false)
    } catch (caught) {
      setRequestError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<RefundRow>> = [
    {
      id: 'number',
      header: 'Refund',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-mono text-xs">{row.refundNumber}</span>
      ),
    },
    {
      id: 'student',
      header: 'Student',
      cell: (row) => (
        <span className="font-medium">{studentLabel(row.studentId)}</span>
      ),
    },
    {
      id: 'date',
      header: 'Date',
      cell: (row) => formatDate(row.refundDate),
    },
    {
      id: 'amount',
      header: 'Amount',
      align: 'end',
      cell: (row) => formatMoney(row.amount, row.currencyCode),
      sortValue: (row) => Number(row.amount),
    },
    { id: 'method', header: 'Method', cell: (row) => row.methodCode },
    { id: 'reason', header: 'Reason', cell: (row) => row.reason ?? '—' },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => <StatusBadge code={row.statusCode} />,
    },
    {
      id: 'actions',
      header: '',
      align: 'end',
      alwaysVisible: true,
      cell: (row) => {
        if (!canManage) return null
        if (row.statusCode === 'pending') {
          return (
            <div className="flex justify-end gap-1.5">
              <Button
                size="xs"
                onClick={() => {
                  void decideRefund
                    .mutateAsync({
                      id: row.id,
                      input: { decision: 'approved', reason: null },
                    })
                    .then(() => notifySuccess('Refund approved'))
                    .catch((caught: unknown) =>
                      notifyError(errorMessage(caught)),
                    )
                }}
              >
                Approve
              </Button>
              <Button
                size="xs"
                variant="destructive"
                onClick={() => {
                  void decideRefund
                    .mutateAsync({
                      id: row.id,
                      input: { decision: 'rejected', reason: null },
                    })
                    .then(() => notifySuccess('Refund rejected'))
                    .catch((caught: unknown) =>
                      notifyError(errorMessage(caught)),
                    )
                }}
              >
                Reject
              </Button>
            </div>
          )
        }
        if (row.statusCode === 'approved') {
          return (
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                void processRefund
                  .mutateAsync({ id: row.id })
                  .then(() => notifySuccess('Refund paid out'))
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              Mark paid
            </Button>
          )
        }
        return null
      },
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="School finance"
      title="Refunds."
      description="A refund can never exceed what was actually collected net of earlier refunds. Approve first, then mark it paid out — processing rolls the amount onto the invoice."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setValues((current) => ({
                ...current,
                studentId: studentRows.at(0)?.id ?? '',
              }))
              setRequestError(null)
              setRequestOpen(true)
            }}
          >
            Request refund
          </Button>
        ) : null
      }
      panelTitle="Refunds"
      panelDescription="Pending requests need approval before payout."
      toolbar={
        <SelectFilter
          label="Status"
          value={statusCode}
          onChange={setStatusCode}
          options={[
            { value: 'pending', label: 'Pending' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
            { value: 'processed', label: 'Processed' },
          ]}
          allLabel="All statuses"
        />
      }
      metrics={[
        {
          label: 'Refunds',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Awaiting approval',
          value: String(
            rows.filter((row) => row.statusCode === 'pending').length,
          ),
          hint: 'Needs a decision',
          tone: 'accent',
        },
        {
          label: 'Paid out',
          value: formatMoney(
            rows
              .filter((row) => row.statusCode === 'processed')
              .reduce((total, row) => total + Number(row.amount), 0),
          ),
          hint: 'Processed refunds',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No refunds"
      emptyDescription="Raise a request against a paid invoice."
      exportFileName="school-refunds"
    >
      <RecordDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        title="Request refund"
        fields={[
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            required: true,
            span: 2,
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.studentCode} — ${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'invoiceId',
            label: 'Invoice',
            kind: 'select',
            span: 2,
            options: invoiceRows
              .filter(
                (row) =>
                  !values.studentId || row.studentId === values.studentId,
              )
              .map((row) => ({
                value: row.id,
                label: `${row.invoiceNumber} — ${formatMoney(row.paidAmount, row.currencyCode)} paid`,
              })),
          },
          {
            key: 'amount',
            label: 'Amount',
            kind: 'number',
            required: true,
            min: 0,
          },
          {
            key: 'refundDate',
            label: 'Refund date',
            kind: 'date',
            required: true,
          },
          {
            key: 'methodCode',
            label: 'Method',
            kind: 'select',
            options: [
              { value: 'cash', label: 'Cash' },
              { value: 'bank_transfer', label: 'Bank transfer' },
              { value: 'cheque', label: 'Cheque' },
              { value: 'credit', label: 'Credit note' },
            ],
          },
          { key: 'reasonCode', label: 'Reason code', kind: 'text' },
          { key: 'reason', label: 'Reason', kind: 'textarea', span: 2 },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submitRequest}
        isPending={requestRefund.isPending}
        error={requestError}
        submitLabel="Request"
      />
    </SchoolListScreen>
  )
}

// --- Aging report -----------------------------------------------------------

// The aging report is keyed by invoice, so the row is given an `id` for the
// table's row key rather than the table being loosened to accept any key.
type AgingRow = NonNullable<
  ReturnType<typeof useAgingReport>['data']
>['rows'][number] & { id: string }

export function SchoolFinanceReportsScreen() {
  const reference = useSchoolReferenceData()
  const [asOf, setAsOf] = React.useState('')
  const query = useAgingReport(asOf ? new Date(asOf) : undefined)
  const [sectionId, setSectionId] = React.useState('')

  const data = query.data
  const sections = reference.data?.sections ?? []
  const rows: Array<AgingRow> = (data?.rows ?? [])
    .filter((row) => !sectionId || row.sectionId === sectionId)
    .map((row) => ({ ...row, id: row.invoiceId }))

  const bucketSeries = data
    ? [
        { bucket: 'Current', amount: data.buckets.current },
        { bucket: '1–30', amount: data.buckets.days1To30 },
        { bucket: '31–60', amount: data.buckets.days31To60 },
        { bucket: '61–90', amount: data.buckets.days61To90 },
        { bucket: '90+', amount: data.buckets.over90 },
      ]
    : []

  const columns: Array<DataTableColumn<AgingRow>> = [
    {
      id: 'invoice',
      header: 'Invoice',
      alwaysVisible: true,
      cell: (row) => (
        <span className="font-mono text-xs">{row.invoiceNumber}</span>
      ),
    },
    {
      id: 'student',
      header: 'Student',
      cell: (row) => (
        <span className="font-medium">
          {row.studentName}
          <span className="ml-2 font-mono text-xs text-muted-foreground">
            {row.studentCode}
          </span>
        </span>
      ),
    },
    {
      id: 'section',
      header: 'Section',
      cell: (row) =>
        nameById(sections, row.sectionId, (section) => section.name),
    },
    { id: 'due', header: 'Due', cell: (row) => formatDate(row.dueDate) },
    {
      id: 'days',
      header: 'Days overdue',
      align: 'end',
      cell: (row) => (
        <span
          className={row.daysOverdue > 90 ? 'font-medium text-destructive' : ''}
        >
          {row.daysOverdue}
        </span>
      ),
      sortValue: (row) => -row.daysOverdue,
    },
    {
      id: 'total',
      header: 'Total',
      align: 'end',
      cell: (row) => formatMoney(row.totalAmount, row.currencyCode),
    },
    {
      id: 'paid',
      header: 'Paid',
      align: 'end',
      cell: (row) => formatMoney(row.paidAmount, row.currencyCode),
    },
    {
      id: 'balance',
      header: 'Balance',
      align: 'end',
      cell: (row) => (
        <span className="font-medium text-destructive">
          {formatMoney(row.balanceAmount, row.currencyCode)}
        </span>
      ),
      sortValue: (row) => -row.balanceAmount,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="School finance"
      title="Aging and collections report."
      description="Every overdue invoice as at the chosen date, bucketed by how stale it is. Sort by days overdue to work the worst first."
      viewPermissions={VIEW}
      panelTitle="Overdue invoices"
      panelDescription="Sorted by balance; use the column header to re-sort."
      toolbar={
        <>
          <DateFilter label="As at" value={asOf} onChange={setAsOf} />
          <SelectFilter
            label="Section"
            value={sectionId}
            onChange={setSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="All sections"
          />
        </>
      }
      metrics={[
        {
          label: 'Overdue invoices',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Overdue balance',
          value: formatMoney(
            rows.reduce((total, row) => total + row.balanceAmount, 0),
          ),
          hint: 'Total outstanding',
          tone: 'accent',
        },
        {
          label: 'Over 90 days',
          value: formatMoney(data?.buckets.over90),
          hint: 'Escalate these',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="Nothing overdue"
      emptyDescription="Every invoice is either paid or still within its due date."
      exportFileName="school-aging"
    >
      <WorkspacePanel
        eyebrow="Buckets"
        title="Aging profile"
        description="Outstanding balance by age band."
      >
        {bucketSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="No aging data"
            description="Overdue invoices appear here once a due date passes."
          />
        ) : (
          <SimpleBarChart
            data={bucketSeries}
            xKey="bucket"
            series={[{ key: 'amount', label: 'Balance' }]}
          />
        )}
      </WorkspacePanel>
    </SchoolListScreen>
  )
}
