'use client'

import * as React from 'react'
import {
  DrawerForm,
  Field,
  fieldInputClassName,
} from '#/components/forms/drawer-form'
import { useFloorMutations } from '#/features/restaurant/floor/use-floor'
import {
  diningAreaUpdateSchema,
  tableSectionUpdateSchema,
  tableUpdateSchema,
} from '#/features/restaurant/floor/validation'
import {
  diningAreaCreateSchema,
  tableCreateSchema,
  tableSectionCreateSchema,
} from '#/features/restaurant/master-data/validation'
import { errorMessage } from '#/features/restaurant/shared/format'

// Setup forms for the floor plan. Each parses its own zod schema before calling
// the mutation, so bad input is caught here instead of round-tripping to the
// server-function validator.

const TABLE_SHAPES = ['square', 'round', 'rectangle', 'booth', 'bar']

function firstIssue(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]?.message ?? 'Check the form'
}

// --- Dining area -------------------------------------------------------------

export interface AreaDialogValues {
  id: string
  code: string
  name: string
  displayOrder: number
  isActive?: boolean
}

export function AreaDialog({
  open,
  onOpenChange,
  branchId,
  area,
  defaultDisplayOrder = 0,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  branchId: string
  area: AreaDialogValues | null
  defaultDisplayOrder?: number
}) {
  const { createDiningArea, updateDiningArea } = useFloorMutations()
  const [code, setCode] = React.useState('')
  const [name, setName] = React.useState('')
  const [displayOrder, setDisplayOrder] = React.useState('0')
  const [isActive, setIsActive] = React.useState('yes')
  const [error, setError] = React.useState<string | null>(null)
  const isBusy = createDiningArea.isPending || updateDiningArea.isPending

  React.useEffect(() => {
    if (open) {
      setCode(area?.code ?? '')
      setName(area?.name ?? '')
      setDisplayOrder(String(area?.displayOrder ?? defaultDisplayOrder))
      setIsActive(area?.isActive === false ? 'no' : 'yes')
      setError(null)
    }
  }, [open, area, defaultDisplayOrder])

  async function submit() {
    setError(null)
    const shared = {
      code: code.trim(),
      name: name.trim(),
      displayOrder: Number(displayOrder) || 0,
    }

    try {
      if (area) {
        const parsed = diningAreaUpdateSchema.safeParse({
          ...shared,
          isActive: isActive !== 'no',
        })
        if (!parsed.success) {
          setError(firstIssue(parsed.error))
          return
        }
        await updateDiningArea.mutateAsync({ id: area.id, input: parsed.data })
      } else {
        const parsed = diningAreaCreateSchema.safeParse({ ...shared, branchId })
        if (!parsed.success) {
          setError(firstIssue(parsed.error))
          return
        }
        await createDiningArea.mutateAsync(parsed.data)
      }
      onOpenChange(false)
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  return (
    <DrawerForm
      open={open}
      onOpenChange={onOpenChange}
      title={area ? 'Edit floor' : 'New floor'}
      description="A floor (dining area) groups sections and tables — e.g. Ground floor, Terrace, Rooftop."
      submitLabel={area ? 'Save floor' : 'Create floor'}
      onSubmit={submit}
      isPending={isBusy}
      error={error}
    >
      <Field label="Code" required>
        <input
          className={fieldInputClassName}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="GF"
          required
        />
      </Field>
      <Field label="Name" required>
        <input
          className={fieldInputClassName}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ground floor"
          required
        />
      </Field>
      <Field label="Display order">
        <input
          type="number"
          min={0}
          className={fieldInputClassName}
          value={displayOrder}
          onChange={(event) => setDisplayOrder(event.target.value)}
        />
      </Field>
      {area ? (
        <Field label="Status">
          <select
            className={fieldInputClassName}
            value={isActive}
            onChange={(event) => setIsActive(event.target.value)}
          >
            <option value="yes">Active</option>
            <option value="no">Inactive</option>
          </select>
        </Field>
      ) : null}
    </DrawerForm>
  )
}

// --- Section -----------------------------------------------------------------

export interface SectionDialogValues {
  id: string
  code: string
  name: string
  displayOrder: number
  isActive?: boolean
}

export function SectionDialog({
  open,
  onOpenChange,
  branchId,
  diningAreaId,
  section,
  defaultDisplayOrder = 0,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  branchId: string
  diningAreaId: string
  section: SectionDialogValues | null
  defaultDisplayOrder?: number
}) {
  const { createSection, updateSection } = useFloorMutations()
  const [code, setCode] = React.useState('')
  const [name, setName] = React.useState('')
  const [displayOrder, setDisplayOrder] = React.useState('0')
  const [isActive, setIsActive] = React.useState('yes')
  const [error, setError] = React.useState<string | null>(null)
  const isBusy = createSection.isPending || updateSection.isPending

  React.useEffect(() => {
    if (open) {
      setCode(section?.code ?? '')
      setName(section?.name ?? '')
      setDisplayOrder(String(section?.displayOrder ?? defaultDisplayOrder))
      setIsActive(section?.isActive === false ? 'no' : 'yes')
      setError(null)
    }
  }, [open, section, defaultDisplayOrder])

  async function submit() {
    setError(null)
    const shared = {
      code: code.trim(),
      name: name.trim(),
      displayOrder: Number(displayOrder) || 0,
    }

    try {
      if (section) {
        const parsed = tableSectionUpdateSchema.safeParse({
          ...shared,
          isActive: isActive !== 'no',
        })
        if (!parsed.success) {
          setError(firstIssue(parsed.error))
          return
        }
        await updateSection.mutateAsync({ id: section.id, input: parsed.data })
      } else {
        const parsed = tableSectionCreateSchema.safeParse({
          ...shared,
          branchId,
          diningAreaId,
        })
        if (!parsed.success) {
          setError(firstIssue(parsed.error))
          return
        }
        await createSection.mutateAsync(parsed.data)
      }
      onOpenChange(false)
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  return (
    <DrawerForm
      open={open}
      onOpenChange={onOpenChange}
      title={section ? 'Edit section' : 'New section'}
      description="Sections split a floor into service zones — e.g. Window, Patio, Bar."
      submitLabel={section ? 'Save section' : 'Create section'}
      onSubmit={submit}
      isPending={isBusy}
      error={error}
    >
      <Field label="Code" required>
        <input
          className={fieldInputClassName}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="WIN"
          required
        />
      </Field>
      <Field label="Name" required>
        <input
          className={fieldInputClassName}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Window side"
          required
        />
      </Field>
      <Field label="Display order">
        <input
          type="number"
          min={0}
          className={fieldInputClassName}
          value={displayOrder}
          onChange={(event) => setDisplayOrder(event.target.value)}
        />
      </Field>
      {section ? (
        <Field label="Status">
          <select
            className={fieldInputClassName}
            value={isActive}
            onChange={(event) => setIsActive(event.target.value)}
          >
            <option value="yes">Active</option>
            <option value="no">Inactive</option>
          </select>
        </Field>
      ) : null}
    </DrawerForm>
  )
}

// --- Table -------------------------------------------------------------------

export interface TableDialogValues {
  id: string
  code: string
  seats: number
  minCapacity: number | null
  shape: string | null
  isActive?: boolean
}

export function TableDialog({
  open,
  onOpenChange,
  branchId,
  sectionId,
  table,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  branchId: string
  sectionId: string
  table: TableDialogValues | null
}) {
  const { createTable, updateTable } = useFloorMutations()
  const [code, setCode] = React.useState('')
  const [seats, setSeats] = React.useState('2')
  const [minCapacity, setMinCapacity] = React.useState('')
  const [shape, setShape] = React.useState('')
  const [isActive, setIsActive] = React.useState('yes')
  const [error, setError] = React.useState<string | null>(null)
  const isBusy = createTable.isPending || updateTable.isPending

  React.useEffect(() => {
    if (open) {
      setCode(table?.code ?? '')
      setSeats(String(table?.seats ?? 2))
      setMinCapacity(table?.minCapacity ? String(table.minCapacity) : '')
      setShape(table?.shape ?? '')
      setIsActive(table?.isActive === false ? 'no' : 'yes')
      setError(null)
    }
  }, [open, table])

  async function submit() {
    setError(null)
    const shared = {
      code: code.trim(),
      seats: Number(seats) || 2,
      minCapacity: minCapacity.trim() === '' ? null : Number(minCapacity),
      shape: shape.trim() === '' ? null : shape.trim(),
    }

    try {
      if (table) {
        const parsed = tableUpdateSchema.safeParse({
          ...shared,
          isActive: isActive !== 'no',
        })
        if (!parsed.success) {
          setError(firstIssue(parsed.error))
          return
        }
        await updateTable.mutateAsync({ id: table.id, input: parsed.data })
      } else {
        const parsed = tableCreateSchema.safeParse({
          ...shared,
          branchId,
          sectionId,
        })
        if (!parsed.success) {
          setError(firstIssue(parsed.error))
          return
        }
        await createTable.mutateAsync(parsed.data)
      }
      onOpenChange(false)
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  return (
    <DrawerForm
      open={open}
      onOpenChange={onOpenChange}
      title={table ? 'Edit table' : 'New table'}
      description="Table codes must be unique per branch — they are what waiters and the kitchen see."
      submitLabel={table ? 'Save table' : 'Create table'}
      onSubmit={submit}
      isPending={isBusy}
      error={error}
    >
      <Field label="Code" required>
        <input
          className={fieldInputClassName}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="T1"
          required
        />
      </Field>
      <Field
        label="Shape"
        hint="Drives how the table is drawn on the designer canvas."
      >
        <select
          className={fieldInputClassName}
          value={shape}
          onChange={(event) => setShape(event.target.value)}
        >
          <option value="">Any</option>
          {TABLE_SHAPES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Seats" required>
        <input
          type="number"
          min={1}
          max={100}
          className={fieldInputClassName}
          value={seats}
          onChange={(event) => setSeats(event.target.value)}
          required
        />
      </Field>
      <Field
        label="Minimum guests"
        hint="Optional — blocks seating small parties here."
      >
        <input
          type="number"
          min={1}
          max={100}
          className={fieldInputClassName}
          value={minCapacity}
          onChange={(event) => setMinCapacity(event.target.value)}
        />
      </Field>
      {table ? (
        <Field label="Status">
          <select
            className={fieldInputClassName}
            value={isActive}
            onChange={(event) => setIsActive(event.target.value)}
          >
            <option value="yes">Active</option>
            <option value="no">Inactive</option>
          </select>
        </Field>
      ) : null}
    </DrawerForm>
  )
}

// --- Staff assignment --------------------------------------------------------

export interface AssignStaffScope {
  branchId: string
  diningAreaId: string
  sectionId?: string | null
  tableId?: string | null
}

export function AssignStaffDialog({
  open,
  onOpenChange,
  scope,
  role,
  title,
  description,
  members,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  scope: AssignStaffScope
  role: 'FLOOR_MANAGER' | 'WAITER'
  title: string
  description: string
  members: Array<{
    profileId: string
    displayName: string
    roleLabel?: string | null
  }>
}) {
  const { upsertAssignment } = useFloorMutations()
  const [profileId, setProfileId] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (open) {
      setProfileId('')
      setError(null)
    }
  }, [open])

  async function submit() {
    if (!profileId) {
      setError('Select a team member first.')
      return
    }
    setError(null)

    try {
      await upsertAssignment.mutateAsync({
        branchId: scope.branchId,
        diningAreaId: scope.diningAreaId,
        sectionId: scope.sectionId ?? null,
        tableId: scope.tableId ?? null,
        profileId,
        role,
      })
      onOpenChange(false)
    } catch (submitError: unknown) {
      setError(errorMessage(submitError))
    }
  }

  return (
    <DrawerForm
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      submitLabel="Assign"
      onSubmit={submit}
      isPending={upsertAssignment.isPending}
      submitDisabled={!profileId}
      error={error}
    >
      <Field label="Team member" required>
        <select
          className={fieldInputClassName}
          value={profileId}
          onChange={(event) => setProfileId(event.target.value)}
          required
        >
          <option value="">Select a member…</option>
          {members.map((member) => (
            <option key={member.profileId} value={member.profileId}>
              {member.displayName}
              {member.roleLabel ? ` — ${member.roleLabel}` : ''}
            </option>
          ))}
        </select>
      </Field>
    </DrawerForm>
  )
}

export { ConfirmDialog } from '#/components/feedback/confirm-dialog'
