'use client'

import * as React from 'react'
import { SimpleBarChart } from '#/components/charts/simple-bar-chart'
import type { DataTableColumn } from '#/components/data/data-table'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { usePermissions } from '#/features/auth/use-permissions'
import { useProductsPage } from '#/features/products/use-products'
import {
  DateFilter,
  Field,
  RecordDialog,
  SchoolListScreen,
  SearchFilter,
  SelectFilter,
  StatusBadge,
  WorkspaceEmptyState,
  WorkspacePanel,
  errorMessage,
  formatDate,
  formatMoney,
  formatNumber,
  nameById,
  selectClassName,
  toOptions,
} from '#/features/school/school-ui'
import {
  useSchoolStaff,
  useStudents,
} from '#/features/school/use-school-people'
import {
  useAssetSummary,
  useItemUsage,
  usePurchaseRequests,
  useSchoolAssets,
  useSchoolInventoryMutations,
  useStockIssue,
  useStockIssues,
  useUsageReport,
} from '#/features/school/use-school-operations'
import { useSchoolReferenceData } from '#/features/school/use-school-setup'
import { notifyError, notifySuccess } from '#/lib/toast/toast-store'

// School inventory screens: issuing books, uniforms, and stationery to students
// and staff; the usage ledger; asset assignments; and purchase requests.
//
// Stock quantities and valuation stay in the Inventory module — these screens
// record the school-side context (which student, chargeable or not) and link out
// by productId.

const VIEW = ['school.inventory.view']
const MANAGE = ['school.inventory.manage']

type IssueLineDraft = {
  productId: string
  quantity: number
  unitCost: number
  notes: string | null
}

// --- Stock issues -----------------------------------------------------------

type StockIssueRow = NonNullable<
  ReturnType<typeof useStockIssues>['data']
>['rows'][number]

export function SchoolStockIssuesScreen() {
  const reference = useSchoolReferenceData()
  const students = useStudents({ statusCode: 'active' }, { take: 300 })
  const staff = useSchoolStaff({}, { take: 300 })
  const products = useProductsPage({ take: 200 })
  const [recipientType, setRecipientType] = React.useState('')
  const [statusCode, setStatusCode] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useStockIssues(
    {
      recipientType: recipientType || undefined,
      statusCode: statusCode || undefined,
      search: search || undefined,
    },
    { take: 100 },
  )
  const { createIssue, confirmIssue, deleteIssue } =
    useSchoolInventoryMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [detailFor, setDetailFor] = React.useState<string | null>(null)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [header, setHeader] = React.useState({
    campusId: null as string | null,
    issueDate: new Date().toISOString().slice(0, 10),
    recipientType: 'student' as 'student' | 'staff' | 'section' | 'department',
    studentId: null as string | null,
    staffProfileId: null as string | null,
    sectionId: null as string | null,
    purposeCode: 'issue' as 'issue' | 'replacement' | 'loan' | 'consumption',
    isChargeable: false,
    notes: null as string | null,
  })
  const [lines, setLines] = React.useState<Array<IssueLineDraft>>([])

  const rows = query.data?.rows ?? []
  const campuses = reference.data?.campuses ?? []
  const sections = reference.data?.sections ?? []
  const studentRows = students.data?.rows ?? []
  const staffRows = staff.data?.rows ?? []
  const productRows = products.data?.items ?? []

  const recipientLabel = (row: StockIssueRow) => {
    if (row.studentId) {
      return nameById(
        studentRows,
        row.studentId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    if (row.staffProfileId) {
      return nameById(
        staffRows,
        row.staffProfileId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    if (row.sectionId) {
      return nameById(sections, row.sectionId, (item) => item.name)
    }
    return '—'
  }

  const addLine = () => {
    setLines((current) => [
      ...current,
      {
        productId: productRows.at(0)?.id ?? '',
        quantity: 1,
        unitCost: 0,
        notes: null,
      },
    ])
  }

  const submitCreate = async () => {
    setError(null)
    if (lines.length === 0) {
      setError('Add at least one item to the issue.')
      return
    }
    try {
      await createIssue.mutateAsync({
        input: {
          ...header,
          issueDate: new Date(header.issueDate),
          lines: lines.map((line) => ({
            productId: line.productId,
            productName:
              productRows.find((product) => product.id === line.productId)
                ?.name ?? null,
            quantity: line.quantity,
            unitCost: line.unitCost,
            notes: line.notes,
          })),
        },
      })
      notifySuccess('Issue created as draft')
      setCreateOpen(false)
      setLines([])
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<StockIssueRow>> = [
    {
      id: 'number',
      header: 'Issue',
      alwaysVisible: true,
      cell: (row) => (
        <button
          type="button"
          className="font-mono text-xs underline-offset-2 hover:underline"
          onClick={() => setDetailFor(row.id)}
        >
          {row.issueNumber}
        </button>
      ),
    },
    {
      id: 'date',
      header: 'Date',
      cell: (row) => formatDate(row.issueDate),
      sortValue: (row) => formatDate(row.issueDate),
    },
    { id: 'type', header: 'Recipient type', cell: (row) => row.recipientType },
    {
      id: 'recipient',
      header: 'Recipient',
      cell: (row) => <span className="font-medium">{recipientLabel(row)}</span>,
    },
    { id: 'purpose', header: 'Purpose', cell: (row) => row.purposeCode },
    {
      id: 'quantity',
      header: 'Quantity',
      align: 'end',
      cell: (row) => Number(row.totalQuantity),
    },
    {
      id: 'value',
      header: 'Value',
      align: 'end',
      cell: (row) => formatMoney(row.totalValue),
      sortValue: (row) => Number(row.totalValue),
    },
    {
      id: 'chargeable',
      header: 'Chargeable',
      cell: (row) => (row.isChargeable ? 'Yes' : 'No'),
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
        canManage && row.statusCode === 'draft' ? (
          <div className="flex justify-end gap-1.5">
            <Button
              size="xs"
              onClick={() => {
                void confirmIssue
                  .mutateAsync({ id: row.id })
                  .then(() => notifySuccess('Issue confirmed'))
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              Confirm
            </Button>
            <Button
              size="xs"
              variant="destructive"
              onClick={() => {
                void deleteIssue
                  .mutateAsync({ id: row.id })
                  .then(() => notifySuccess('Draft removed'))
                  .catch((caught: unknown) => notifyError(errorMessage(caught)))
              }}
            >
              Remove
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="School inventory"
      title="Issue books, uniforms, and supplies."
      description="An issue starts as a draft so the lines can be corrected; only a draft can be edited or deleted. Confirming stamps it as issued and writes the usage ledger."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setHeader((current) => ({
                ...current,
                campusId: campuses.at(0)?.id ?? null,
                studentId: studentRows.at(0)?.id ?? null,
              }))
              setLines([])
              setError(null)
              setCreateOpen(true)
            }}
          >
            New issue
          </Button>
        ) : null
      }
      panelTitle="Stock issues"
      panelDescription="Click an issue number to see its lines."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Issue number"
          />
          <SelectFilter
            label="Recipient"
            value={recipientType}
            onChange={setRecipientType}
            options={[
              { value: 'student', label: 'Student' },
              { value: 'staff', label: 'Staff' },
              { value: 'section', label: 'Section' },
              { value: 'department', label: 'Department' },
            ]}
            allLabel="Any recipient"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'issued', label: 'Issued' },
            ]}
            allLabel="All statuses"
          />
        </>
      }
      metrics={[
        {
          label: 'Issues',
          value: query.isLoading ? '—' : formatNumber(query.data?.total),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Awaiting confirmation',
          value: String(
            rows.filter((row) => row.statusCode === 'draft').length,
          ),
          hint: 'Still drafts',
          tone: 'accent',
        },
        {
          label: 'Chargeable value',
          value: formatMoney(
            rows
              .filter((row) => row.isChargeable)
              .reduce((total, row) => total + Number(row.totalValue), 0),
          ),
          hint: 'Billed back to families',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No stock issues"
      emptyDescription="Create one to hand items to a student or staff member."
      exportFileName="school-stock-issues"
    >
      <StockIssueDetailDialog
        issueId={detailFor}
        onClose={() => setDetailFor(null)}
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New stock issue</DialogTitle>
            <DialogDescription>
              Created as a draft. A student issue must name the student; a staff
              issue must name the staff member.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Issue date">
              <Input
                type="date"
                value={header.issueDate}
                onChange={(event) =>
                  setHeader((current) => ({
                    ...current,
                    issueDate: event.target.value,
                  }))
                }
              />
            </Field>
            <Field label="Recipient type">
              <select
                className={selectClassName}
                value={header.recipientType}
                onChange={(event) =>
                  setHeader((current) => ({
                    ...current,
                    recipientType: event.target
                      .value as (typeof current)['recipientType'],
                  }))
                }
              >
                <option value="student">Student</option>
                <option value="staff">Staff</option>
                <option value="section">Section</option>
                <option value="department">Department</option>
              </select>
            </Field>
            {header.recipientType === 'student' ? (
              <Field label="Student">
                <select
                  className={selectClassName}
                  value={header.studentId ?? ''}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      studentId: event.target.value || null,
                    }))
                  }
                >
                  <option value="">Select…</option>
                  {studentRows.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.studentCode} — {row.firstName} {row.lastName}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {header.recipientType === 'staff' ? (
              <Field label="Staff member">
                <select
                  className={selectClassName}
                  value={header.staffProfileId ?? ''}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      staffProfileId: event.target.value || null,
                    }))
                  }
                >
                  <option value="">Select…</option>
                  {staffRows.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.firstName} {row.lastName}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {header.recipientType === 'section' ? (
              <Field label="Section">
                <select
                  className={selectClassName}
                  value={header.sectionId ?? ''}
                  onChange={(event) =>
                    setHeader((current) => ({
                      ...current,
                      sectionId: event.target.value || null,
                    }))
                  }
                >
                  <option value="">Select…</option>
                  {sections.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            <Field label="Purpose">
              <select
                className={selectClassName}
                value={header.purposeCode}
                onChange={(event) =>
                  setHeader((current) => ({
                    ...current,
                    purposeCode: event.target
                      .value as (typeof current)['purposeCode'],
                  }))
                }
              >
                <option value="issue">Issue</option>
                <option value="replacement">Replacement</option>
                <option value="loan">Loan</option>
                <option value="consumption">Consumption</option>
              </select>
            </Field>
            <label className="flex items-center gap-2 pt-5 text-sm">
              <input
                type="checkbox"
                checked={header.isChargeable}
                onChange={(event) =>
                  setHeader((current) => ({
                    ...current,
                    isChargeable: event.target.checked,
                  }))
                }
              />
              <span>Chargeable to the family</span>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Items
              </h3>
              <Button size="xs" variant="outline" onClick={addLine}>
                Add item
              </Button>
            </div>

            {lines.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No items yet — add at least one.
              </p>
            ) : (
              <div className="space-y-2">
                {lines.map((line, index) => (
                  <div
                    key={index}
                    className="grid gap-2 rounded-lg border border-border bg-card p-2 sm:grid-cols-4"
                  >
                    <select
                      className={selectClassName}
                      value={line.productId}
                      onChange={(event) =>
                        setLines((current) =>
                          current.map((row, rowIndex) =>
                            rowIndex === index
                              ? { ...row, productId: event.target.value }
                              : row,
                          ),
                        )
                      }
                    >
                      <option value="">Select product…</option>
                      {productRows.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name} · {product.sku}
                        </option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      min={0.001}
                      step={0.001}
                      placeholder="Quantity"
                      value={line.quantity}
                      onChange={(event) =>
                        setLines((current) =>
                          current.map((row, rowIndex) =>
                            rowIndex === index
                              ? { ...row, quantity: Number(event.target.value) }
                              : row,
                          ),
                        )
                      }
                    />
                    <Input
                      type="number"
                      min={0}
                      placeholder="Unit cost"
                      value={line.unitCost}
                      onChange={(event) =>
                        setLines((current) =>
                          current.map((row, rowIndex) =>
                            rowIndex === index
                              ? { ...row, unitCost: Number(event.target.value) }
                              : row,
                          ),
                        )
                      }
                    />
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        setLines((current) =>
                          current.filter((_, rowIndex) => rowIndex !== index),
                        )
                      }
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error ? (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void submitCreate()}
              disabled={createIssue.isPending}
            >
              {createIssue.isPending ? 'Saving…' : 'Create draft'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </SchoolListScreen>
  )
}

function StockIssueDetailDialog({
  issueId,
  onClose,
}: {
  issueId: string | null
  onClose: () => void
}) {
  const detail = useStockIssue(issueId)
  const products = useProductsPage({ take: 200 })

  const issue = detail.data?.issue
  const lines = detail.data?.lines ?? []
  const productRows = products.data?.items ?? []

  return (
    <Dialog
      open={issueId !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{issue?.issueNumber ?? 'Stock issue'}</DialogTitle>
          <DialogDescription>
            {issue
              ? `${formatDate(issue.issueDate)} · ${issue.recipientType} · ${issue.statusCode}`
              : 'Loading…'}
          </DialogDescription>
        </DialogHeader>

        {detail.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading issue…</p>
        ) : lines.length === 0 ? (
          <WorkspaceEmptyState
            title="No lines"
            description="This issue has no items recorded."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2">Item</th>
                  <th className="py-2 text-right">Quantity</th>
                  <th className="py-2 text-right">Unit cost</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.id} className="border-b border-border/60">
                    <td className="py-2 font-medium">
                      {line.productName ??
                        nameById(
                          productRows,
                          line.productId,
                          (product) => product.name,
                        )}
                    </td>
                    <td className="py-2 text-right">{Number(line.quantity)}</td>
                    <td className="py-2 text-right">
                      {formatMoney(line.unitCost)}
                    </td>
                    <td className="py-2 text-right">
                      {formatMoney(line.totalCost)}
                    </td>
                    <td className="py-2">{line.notes ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

// --- Usage ledger -----------------------------------------------------------

type UsageRow = NonNullable<ReturnType<typeof useItemUsage>['data']>[number]

export function ItemUsageScreen() {
  const reference = useSchoolReferenceData()
  const products = useProductsPage({ take: 200 })
  const students = useStudents({}, { take: 300 })
  const [productId, setProductId] = React.useState('')
  const [sectionId, setSectionId] = React.useState('')
  const [from, setFrom] = React.useState('')
  const [to, setTo] = React.useState('')
  const query = useItemUsage(
    {
      productId: productId || undefined,
      sectionId: sectionId || undefined,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    },
    { take: 200 },
  )
  const report = useUsageReport({
    from: from ? new Date(from) : undefined,
    to: to ? new Date(to) : undefined,
  })
  const { recordUsage } = useSchoolInventoryMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [recordOpen, setRecordOpen] = React.useState(false)
  const [recordError, setRecordError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState({
    productId: '',
    usageType: 'consumption' as
      | 'issue'
      | 'consumption'
      | 'damage'
      | 'loss'
      | 'return',
    sectionId: null as string | null,
    studentId: null as string | null,
    quantity: 1,
    unitCost: 0,
    usedOn: new Date().toISOString().slice(0, 10),
    isDamaged: false,
    isLost: false,
    notes: null as string | null,
  })

  const rows = query.data ?? []
  const sections = reference.data?.sections ?? []
  const productRows = products.data?.items ?? []
  const studentRows = students.data?.rows ?? []

  const productLabel = (id: string) =>
    nameById(productRows, id, (product) => product.name)

  const usageSeries = (report.data?.byProduct ?? [])
    .slice(0, 12)
    .map((row) => ({
      product: productLabel(row.productId),
      quantity: row.quantity,
      cost: row.cost,
    }))

  const submitRecord = async () => {
    setRecordError(null)
    try {
      await recordUsage.mutateAsync({
        input: {
          ...values,
          productName: productLabel(values.productId),
          totalCost: values.unitCost * values.quantity,
          usedOn: new Date(values.usedOn),
        },
      })
      notifySuccess('Usage recorded')
      setRecordOpen(false)
    } catch (caught) {
      setRecordError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<UsageRow>> = [
    {
      id: 'date',
      header: 'Date',
      alwaysVisible: true,
      cell: (row) => formatDate(row.usedOn),
      sortValue: (row) => formatDate(row.usedOn),
    },
    {
      id: 'product',
      header: 'Item',
      cell: (row) => (
        <span className="font-medium">
          {row.productName ?? productLabel(row.productId)}
        </span>
      ),
    },
    { id: 'type', header: 'Usage', cell: (row) => row.usageType },
    {
      id: 'section',
      header: 'Section',
      cell: (row) =>
        nameById(sections, row.sectionId, (section) => section.name),
    },
    {
      id: 'student',
      header: 'Student',
      cell: (row) =>
        nameById(
          studentRows,
          row.studentId,
          (student) => `${student.firstName} ${student.lastName}`,
        ),
    },
    {
      id: 'quantity',
      header: 'Quantity',
      align: 'end',
      cell: (row) => Number(row.quantity),
    },
    {
      id: 'cost',
      header: 'Cost',
      align: 'end',
      cell: (row) => formatMoney(row.totalCost),
      sortValue: (row) => Number(row.totalCost),
    },
    {
      id: 'condition',
      header: 'Condition',
      cell: (row) => (row.isLost ? 'Lost' : row.isDamaged ? 'Damaged' : 'Good'),
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="School inventory"
      title="Usage and consumption."
      description="What was actually consumed, damaged, or lost, and by whom. Confirming a stock issue writes here automatically; use Record for anything outside an issue."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setValues((current) => ({
                ...current,
                productId: productId || (productRows.at(0)?.id ?? ''),
              }))
              setRecordError(null)
              setRecordOpen(true)
            }}
          >
            Record usage
          </Button>
        ) : null
      }
      panelTitle="Usage ledger"
      panelDescription="Newest first."
      toolbar={
        <>
          <SelectFilter
            label="Item"
            value={productId}
            onChange={setProductId}
            options={productRows.map((product) => ({
              value: product.id,
              label: product.name,
            }))}
            allLabel="All items"
          />
          <SelectFilter
            label="Section"
            value={sectionId}
            onChange={setSectionId}
            options={toOptions(sections, (section) => section.name)}
            allLabel="All sections"
          />
          <DateFilter label="From" value={from} onChange={setFrom} />
          <DateFilter label="To" value={to} onChange={setTo} />
        </>
      }
      metrics={[
        {
          label: 'Movements',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Cost',
          value: formatMoney(
            rows.reduce((total, row) => total + Number(row.totalCost), 0),
          ),
          hint: 'Across the filter',
          tone: 'accent',
        },
        {
          label: 'Damaged or lost',
          value: String(
            rows.filter((row) => row.isDamaged || row.isLost).length,
          ),
          hint: 'Chargeable events',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No usage recorded"
      emptyDescription="Confirm a stock issue, or record usage directly."
      exportFileName="school-item-usage"
    >
      <WorkspacePanel
        eyebrow="Report"
        title="Most-used items"
        description="Quantity and cost by item over the window."
      >
        {usageSeries.length === 0 ? (
          <WorkspaceEmptyState
            title="Nothing to report"
            description="Usage appears here once items are issued."
          />
        ) : (
          <SimpleBarChart
            data={usageSeries}
            xKey="product"
            series={[
              { key: 'quantity', label: 'Quantity' },
              { key: 'cost', label: 'Cost' },
            ]}
            horizontal
            height={Math.max(240, usageSeries.length * 34)}
          />
        )}
      </WorkspacePanel>

      <RecordDialog
        open={recordOpen}
        onOpenChange={setRecordOpen}
        title="Record usage"
        fields={[
          {
            key: 'productId',
            label: 'Item',
            kind: 'select',
            required: true,
            span: 2,
            options: productRows.map((product) => ({
              value: product.id,
              label: `${product.name} · ${product.sku}`,
            })),
          },
          {
            key: 'usageType',
            label: 'Usage type',
            kind: 'select',
            options: [
              { value: 'issue', label: 'Issue' },
              { value: 'consumption', label: 'Consumption' },
              { value: 'damage', label: 'Damage' },
              { value: 'loss', label: 'Loss' },
              { value: 'return', label: 'Return' },
            ],
          },
          { key: 'usedOn', label: 'Used on', kind: 'date', required: true },
          {
            key: 'sectionId',
            label: 'Section',
            kind: 'select',
            options: toOptions(sections, (section) => section.name),
          },
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'quantity',
            label: 'Quantity',
            kind: 'number',
            required: true,
            min: 0.001,
            step: 0.001,
          },
          { key: 'unitCost', label: 'Unit cost', kind: 'number', min: 0 },
          { key: 'isDamaged', label: 'Damaged', kind: 'checkbox' },
          { key: 'isLost', label: 'Lost', kind: 'checkbox' },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submitRecord}
        isPending={recordUsage.isPending}
        error={recordError}
        submitLabel="Record"
      />
    </SchoolListScreen>
  )
}

// --- Assets -----------------------------------------------------------------

type AssetRow = NonNullable<
  ReturnType<typeof useSchoolAssets>['data']
>['rows'][number]

export function SchoolAssetsScreen() {
  const reference = useSchoolReferenceData()
  const staff = useSchoolStaff({}, { take: 300 })
  const students = useStudents({}, { take: 300 })
  const summary = useAssetSummary()
  const [statusCode, setStatusCode] = React.useState('assigned')
  const [roomId, setRoomId] = React.useState('')
  const [search, setSearch] = React.useState('')
  const query = useSchoolAssets(
    {
      statusCode: statusCode || undefined,
      roomId: roomId || undefined,
      search: search || undefined,
    },
    { take: 200 },
  )
  const { assignAsset, returnAsset } = useSchoolInventoryMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [assignOpen, setAssignOpen] = React.useState(false)
  const [assignError, setAssignError] = React.useState<string | null>(null)
  const [returnFor, setReturnFor] = React.useState<AssetRow | null>(null)
  const [returnError, setReturnError] = React.useState<string | null>(null)
  const [assignValues, setAssignValues] = React.useState({
    assetTag: '',
    assetName: '',
    campusId: null as string | null,
    roomId: null as string | null,
    assigneeType: 'room' as 'room' | 'staff' | 'student' | 'department',
    staffProfileId: null as string | null,
    studentId: null as string | null,
    assignedOn: new Date().toISOString().slice(0, 10),
    dueBackOn: null as string | null,
    conditionCode: 'good' as 'new' | 'good' | 'fair' | 'poor',
    notes: null as string | null,
  })
  const [returnValues, setReturnValues] = React.useState({
    conditionCode: 'good' as 'new' | 'good' | 'fair' | 'poor',
    isDamaged: false,
    isLost: false,
    chargedAmount: null as number | null,
    notes: null as string | null,
  })

  const rows = query.data?.rows ?? []
  const campuses = reference.data?.campuses ?? []
  const rooms = reference.data?.rooms ?? []
  const staffRows = staff.data?.rows ?? []
  const studentRows = students.data?.rows ?? []
  const summaryRows = summary.data ?? []

  const countOf = (code: string) =>
    summaryRows.find((row) => row.statusCode === code)?.count ?? 0

  const holderLabel = (row: AssetRow) => {
    if (row.staffProfileId) {
      return nameById(
        staffRows,
        row.staffProfileId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    if (row.studentId) {
      return nameById(
        studentRows,
        row.studentId,
        (item) => `${item.firstName} ${item.lastName}`,
      )
    }
    if (row.roomId) {
      return nameById(rooms, row.roomId, (item) => item.name)
    }
    return '—'
  }

  const submitAssign = async () => {
    setAssignError(null)
    try {
      await assignAsset.mutateAsync({
        input: {
          ...assignValues,
          assignedOn: new Date(assignValues.assignedOn),
          dueBackOn: assignValues.dueBackOn
            ? new Date(assignValues.dueBackOn)
            : null,
        },
      })
      notifySuccess('Asset assigned')
      setAssignOpen(false)
    } catch (caught) {
      setAssignError(errorMessage(caught))
    }
  }

  const submitReturn = async () => {
    if (!returnFor) return
    setReturnError(null)
    try {
      await returnAsset.mutateAsync({
        id: returnFor.id,
        input: returnValues,
      })
      notifySuccess('Asset returned')
      setReturnFor(null)
    } catch (caught) {
      setReturnError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<AssetRow>> = [
    {
      id: 'tag',
      header: 'Tag',
      cell: (row) => <span className="font-mono text-xs">{row.assetTag}</span>,
    },
    {
      id: 'name',
      header: 'Asset',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.assetName}</span>,
      sortValue: (row) => row.assetName,
    },
    { id: 'assignee', header: 'Assigned to', cell: (row) => holderLabel(row) },
    { id: 'type', header: 'Type', cell: (row) => row.assigneeType },
    {
      id: 'assigned',
      header: 'Assigned on',
      cell: (row) => formatDate(row.assignedOn),
    },
    {
      id: 'due',
      header: 'Due back',
      cell: (row) => formatDate(row.dueBackOn),
    },
    { id: 'condition', header: 'Condition', cell: (row) => row.conditionCode },
    {
      id: 'flags',
      header: 'Flags',
      cell: (row) => (row.isLost ? 'Lost' : row.isDamaged ? 'Damaged' : '—'),
    },
    {
      id: 'charged',
      header: 'Charged',
      align: 'end',
      cell: (row) =>
        row.chargedAmount === null ? '—' : formatMoney(row.chargedAmount),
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
        canManage && row.statusCode === 'assigned' ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setReturnValues({
                conditionCode: row.conditionCode as 'good',
                isDamaged: false,
                isLost: false,
                chargedAmount: null,
                notes: null,
              })
              setReturnError(null)
              setReturnFor(row)
            }}
          >
            Return
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="School inventory"
      title="Assets on loan."
      description="Laptops, instruments, sports kit, and room equipment. A tag can only carry one open assignment — return it before it can be issued again."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setAssignValues((current) => ({
                ...current,
                campusId: campuses.at(0)?.id ?? null,
              }))
              setAssignError(null)
              setAssignOpen(true)
            }}
          >
            Assign asset
          </Button>
        ) : null
      }
      panelTitle="Asset assignments"
      panelDescription="Filter by status to see what is out or already back."
      toolbar={
        <>
          <SearchFilter
            value={search}
            onChange={setSearch}
            placeholder="Tag or asset name"
          />
          <SelectFilter
            label="Status"
            value={statusCode}
            onChange={setStatusCode}
            options={[
              { value: 'assigned', label: 'Assigned' },
              { value: 'returned', label: 'Returned' },
              { value: 'lost', label: 'Lost' },
            ]}
            allLabel="All statuses"
          />
          <SelectFilter
            label="Room"
            value={roomId}
            onChange={setRoomId}
            options={toOptions(rooms, (room) => room.name)}
            allLabel="All rooms"
          />
        </>
      }
      metrics={[
        {
          label: 'Out on loan',
          value: summary.isLoading ? '—' : formatNumber(countOf('assigned')),
          hint: 'Currently assigned',
          tone: 'red',
        },
        {
          label: 'Returned',
          value: formatNumber(countOf('returned')),
          hint: 'Back in store',
          tone: 'accent',
        },
        {
          label: 'Lost',
          value: formatNumber(countOf('lost')),
          hint: 'Written off',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No asset assignments"
      emptyDescription="Assign an asset to a room, staff member, or student."
      exportFileName="school-assets"
    >
      <RecordDialog
        open={assignOpen}
        onOpenChange={setAssignOpen}
        title="Assign asset"
        description="The tag must be free — an already-assigned tag is rejected."
        fields={[
          { key: 'assetTag', label: 'Asset tag', kind: 'text', required: true },
          {
            key: 'assetName',
            label: 'Asset name',
            kind: 'text',
            required: true,
          },
          {
            key: 'assigneeType',
            label: 'Assign to',
            kind: 'select',
            options: [
              { value: 'room', label: 'Room' },
              { value: 'staff', label: 'Staff member' },
              { value: 'student', label: 'Student' },
              { value: 'department', label: 'Department' },
            ],
          },
          {
            key: 'campusId',
            label: 'Campus',
            kind: 'select',
            options: toOptions(campuses, (campus) => campus.name),
          },
          {
            key: 'roomId',
            label: 'Room',
            kind: 'select',
            options: toOptions(rooms, (room) => room.name),
          },
          {
            key: 'staffProfileId',
            label: 'Staff member',
            kind: 'select',
            options: staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'studentId',
            label: 'Student',
            kind: 'select',
            options: studentRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
          },
          {
            key: 'assignedOn',
            label: 'Assigned on',
            kind: 'date',
            required: true,
          },
          { key: 'dueBackOn', label: 'Due back on', kind: 'date' },
          {
            key: 'conditionCode',
            label: 'Condition',
            kind: 'select',
            options: [
              { value: 'new', label: 'New' },
              { value: 'good', label: 'Good' },
              { value: 'fair', label: 'Fair' },
              { value: 'poor', label: 'Poor' },
            ],
          },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={assignValues}
        onChange={setAssignValues}
        onSubmit={submitAssign}
        isPending={assignAsset.isPending}
        error={assignError}
        submitLabel="Assign"
      />

      <RecordDialog
        open={returnFor !== null}
        onOpenChange={(next) => {
          if (!next) setReturnFor(null)
        }}
        title={returnFor ? `Return ${returnFor.assetName}` : 'Return asset'}
        description="Marking it lost keeps it out of circulation instead of returning it to store."
        fields={[
          {
            key: 'conditionCode',
            label: 'Condition on return',
            kind: 'select',
            options: [
              { value: 'new', label: 'New' },
              { value: 'good', label: 'Good' },
              { value: 'fair', label: 'Fair' },
              { value: 'poor', label: 'Poor' },
            ],
          },
          {
            key: 'chargedAmount',
            label: 'Amount charged',
            kind: 'number',
            min: 0,
          },
          { key: 'isDamaged', label: 'Damaged', kind: 'checkbox' },
          { key: 'isLost', label: 'Lost', kind: 'checkbox' },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={returnValues}
        onChange={setReturnValues}
        onSubmit={submitReturn}
        isPending={returnAsset.isPending}
        error={returnError}
        submitLabel="Return"
      />
    </SchoolListScreen>
  )
}

// --- Purchase requests ------------------------------------------------------

type PurchaseRequestRow = NonNullable<
  ReturnType<typeof usePurchaseRequests>['data']
>[number]

export function SchoolPurchaseRequestsScreen() {
  const reference = useSchoolReferenceData()
  const staff = useSchoolStaff({}, { take: 300 })
  const [statusCode, setStatusCode] = React.useState('')
  const query = usePurchaseRequests({ statusCode: statusCode || undefined })
  const { createPurchaseRequest, updatePurchaseRequest } =
    useSchoolInventoryMutations()
  const { can } = usePermissions()
  const canManage = can(MANAGE)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [values, setValues] = React.useState({
    campusId: null as string | null,
    requestedByStaffId: null as string | null,
    purposeCode: 'supplies' as
      | 'supplies'
      | 'equipment'
      | 'books'
      | 'maintenance'
      | 'other',
    academicYearId: null as string | null,
    budgetAmount: null as number | null,
    neededOn: null as string | null,
    notes: null as string | null,
  })

  const rows = query.data ?? []
  const campuses = reference.data?.campuses ?? []
  const years = reference.data?.academicYears ?? []
  const staffRows = staff.data?.rows ?? []

  const submit = async () => {
    setError(null)
    try {
      const payload = {
        ...values,
        neededOn: values.neededOn ? new Date(values.neededOn) : null,
      }
      if (editingId) {
        await updatePurchaseRequest.mutateAsync({
          id: editingId,
          input: payload,
        })
        notifySuccess('Request updated')
      } else {
        await createPurchaseRequest.mutateAsync({ input: payload })
        notifySuccess('Request raised')
      }
      setFormOpen(false)
    } catch (caught) {
      setError(errorMessage(caught))
    }
  }

  const columns: Array<DataTableColumn<PurchaseRequestRow>> = [
    {
      id: 'purpose',
      header: 'Purpose',
      alwaysVisible: true,
      cell: (row) => <span className="font-medium">{row.purposeCode}</span>,
    },
    {
      id: 'campus',
      header: 'Campus',
      cell: (row) => nameById(campuses, row.campusId, (campus) => campus.name),
    },
    {
      id: 'requester',
      header: 'Requested by',
      cell: (row) =>
        nameById(
          staffRows,
          row.requestedByStaffId,
          (item) => `${item.firstName} ${item.lastName}`,
        ),
    },
    {
      id: 'budget',
      header: 'Budget',
      align: 'end',
      cell: (row) =>
        row.budgetAmount === null ? '—' : formatMoney(row.budgetAmount),
      sortValue: (row) => Number(row.budgetAmount ?? 0),
    },
    {
      id: 'needed',
      header: 'Needed by',
      cell: (row) => formatDate(row.neededOn),
      sortValue: (row) => formatDate(row.neededOn),
    },
    {
      id: 'requisition',
      header: 'Procurement',
      cell: (row) => (row.purchaseRequisitionId ? 'Linked' : 'Not raised'),
    },
    { id: 'notes', header: 'Notes', cell: (row) => row.notes ?? '—' },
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
        canManage ? (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              setEditingId(row.id)
              setError(null)
              setValues({
                campusId: row.campusId,
                requestedByStaffId: row.requestedByStaffId,
                purposeCode: row.purposeCode as (typeof values)['purposeCode'],
                academicYearId: row.academicYearId,
                budgetAmount:
                  row.budgetAmount === null ? null : Number(row.budgetAmount),
                neededOn: row.neededOn ? formatDate(row.neededOn) : null,
                notes: row.notes,
              })
              setFormOpen(true)
            }}
          >
            Edit
          </Button>
        ) : null,
    },
  ]

  return (
    <SchoolListScreen
      eyebrow="School inventory"
      title="Purchase requests."
      description="What the school needs bought. Once procurement raises the matching requisition, the link is stamped here and the request follows the Purchasing module's approval flow rather than a second one."
      viewPermissions={VIEW}
      actions={
        canManage ? (
          <Button
            onClick={() => {
              setEditingId(null)
              setError(null)
              setValues({
                campusId: campuses.at(0)?.id ?? null,
                requestedByStaffId: null,
                purposeCode: 'supplies',
                academicYearId:
                  years.find((year) => year.isCurrent)?.id ?? null,
                budgetAmount: null,
                neededOn: null,
                notes: null,
              })
              setFormOpen(true)
            }}
          >
            Raise request
          </Button>
        ) : null
      }
      panelTitle="Requests"
      panelDescription="Newest first."
      toolbar={
        <SelectFilter
          label="Status"
          value={statusCode}
          onChange={setStatusCode}
          options={[
            { value: 'draft', label: 'Draft' },
            { value: 'submitted', label: 'Submitted' },
            { value: 'approved', label: 'Approved' },
            { value: 'rejected', label: 'Rejected' },
          ]}
          allLabel="All statuses"
        />
      }
      metrics={[
        {
          label: 'Requests',
          value: query.isLoading ? '—' : formatNumber(rows.length),
          hint: 'Matching the filter',
          tone: 'red',
        },
        {
          label: 'Budget requested',
          value: formatMoney(
            rows.reduce(
              (total, row) => total + Number(row.budgetAmount ?? 0),
              0,
            ),
          ),
          hint: 'Across the filter',
          tone: 'accent',
        },
        {
          label: 'Linked to procurement',
          value: String(rows.filter((row) => row.purchaseRequisitionId).length),
          hint: 'Requisition raised',
          tone: 'neutral',
        },
      ]}
      rows={rows}
      columns={columns}
      isLoading={query.isLoading}
      isError={query.isError}
      emptyTitle="No purchase requests"
      emptyDescription="Raise one to ask procurement for something."
      exportFileName="school-purchase-requests"
    >
      <RecordDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editingId ? 'Edit purchase request' : 'Raise purchase request'}
        fields={[
          {
            key: 'purposeCode',
            label: 'Purpose',
            kind: 'select',
            options: [
              { value: 'supplies', label: 'Supplies' },
              { value: 'equipment', label: 'Equipment' },
              { value: 'books', label: 'Books' },
              { value: 'maintenance', label: 'Maintenance' },
              { value: 'other', label: 'Other' },
            ],
          },
          {
            key: 'campusId',
            label: 'Campus',
            kind: 'select',
            options: toOptions(campuses, (campus) => campus.name),
          },
          {
            key: 'requestedByStaffId',
            label: 'Requested by',
            kind: 'select',
            options: staffRows.map((row) => ({
              value: row.id,
              label: `${row.firstName} ${row.lastName}`,
            })),
            hint: 'Defaults to you.',
          },
          {
            key: 'academicYearId',
            label: 'Academic year',
            kind: 'select',
            options: toOptions(years, (year) => year.name),
          },
          { key: 'budgetAmount', label: 'Budget', kind: 'number', min: 0 },
          { key: 'neededOn', label: 'Needed by', kind: 'date' },
          { key: 'notes', label: 'Notes', kind: 'textarea', span: 2 },
        ]}
        values={values}
        onChange={setValues}
        onSubmit={submit}
        isPending={
          createPurchaseRequest.isPending || updatePurchaseRequest.isPending
        }
        error={error}
        submitLabel={editingId ? 'Save' : 'Raise'}
      />
    </SchoolListScreen>
  )
}
