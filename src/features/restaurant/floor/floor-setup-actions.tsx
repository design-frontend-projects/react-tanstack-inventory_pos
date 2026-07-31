'use client'

import * as React from 'react'
import { Link } from '@tanstack/react-router'
import { LayoutGrid, Plus } from 'lucide-react'
import {
  DrawerForm,
  Field,
  fieldInputClassName,
} from '#/components/forms/drawer-form'
import { Button } from '#/components/ui/button'
import {
  AreaDialog,
  SectionDialog,
  TableDialog,
} from '#/features/restaurant/floor/floor-plan-dialogs'
import {
  flattenSectionOptions,
  nextDisplayOrder,
} from '#/features/restaurant/floor/floor-setup-helpers'
import type { SetupArea } from '#/features/restaurant/floor/floor-setup-helpers'

// Lets the live floor define its own floors, sections, and tables instead of
// sending the captain to the floor-plan screen. Only one drawer is ever open
// (a single `mode`), because the table action sheet is itself a Sheet and Radix
// does not stack them cleanly.

type SetupMode =
  | 'none'
  | 'area'
  | 'pick-area'
  | 'section'
  | 'pick-section'
  | 'table'

export interface FloorSetupController {
  canSetup: boolean
  hasAreas: boolean
  hasSections: boolean
  openNewArea: () => void
  openNewSection: (areaId?: string) => void
  openNewTable: (sectionId?: string) => void
  dialogs: React.ReactNode
}

export function useFloorSetup({
  branchId,
  areas,
  canSetup,
}: {
  branchId: string | null
  areas: Array<SetupArea>
  canSetup: boolean
}): FloorSetupController {
  const [mode, setMode] = React.useState<SetupMode>('none')
  const [areaId, setAreaId] = React.useState('')
  const [sectionId, setSectionId] = React.useState('')
  const [pickValue, setPickValue] = React.useState('')

  const sectionOptions = flattenSectionOptions(areas)
  const enabled = canSetup && Boolean(branchId)

  const close = () => {
    setMode('none')
    setPickValue('')
  }

  const startSection = (id: string) => {
    setAreaId(id)
    setMode('section')
  }

  const startTable = (id: string) => {
    setSectionId(id)
    setMode('table')
  }

  const openNewArea = () => {
    if (!enabled) {
      return
    }
    setMode('area')
  }

  // Each entry point walks the hierarchy down as far as it can without asking:
  // no areas → create one first, exactly one → auto-select it, otherwise pick.
  const openNewSection = (preselectedAreaId?: string) => {
    if (!enabled) {
      return
    }
    if (preselectedAreaId) {
      startSection(preselectedAreaId)
      return
    }
    if (areas.length === 0) {
      setMode('area')
      return
    }
    if (areas.length === 1) {
      startSection(areas[0].id)
      return
    }
    setPickValue('')
    setMode('pick-area')
  }

  const openNewTable = (preselectedSectionId?: string) => {
    if (!enabled) {
      return
    }
    if (preselectedSectionId) {
      startTable(preselectedSectionId)
      return
    }
    if (sectionOptions.length === 0) {
      openNewSection()
      return
    }
    if (sectionOptions.length === 1) {
      startTable(sectionOptions[0].id)
      return
    }
    setPickValue('')
    setMode('pick-section')
  }

  const selectedArea = areas.find((area) => area.id === areaId) ?? null

  const dialogs = enabled ? (
    <>
      <AreaDialog
        open={mode === 'area'}
        onOpenChange={(open) => (open ? undefined : close())}
        branchId={branchId as string}
        area={null}
        defaultDisplayOrder={nextDisplayOrder(areas)}
      />

      <DrawerForm
        open={mode === 'pick-area'}
        onOpenChange={(open) => (open ? undefined : close())}
        title="Which floor?"
        description="Pick the floor (dining area) the new section belongs to."
        submitLabel="Continue"
        submitDisabled={!pickValue}
        onSubmit={() => startSection(pickValue)}
      >
        <Field label="Floor" required>
          <select
            className={fieldInputClassName}
            value={pickValue}
            onChange={(event) => setPickValue(event.target.value)}
            required
          >
            <option value="">Select a floor…</option>
            {areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </Field>
      </DrawerForm>

      {mode === 'section' && areaId ? (
        <SectionDialog
          open
          onOpenChange={(open) => (open ? undefined : close())}
          branchId={branchId as string}
          diningAreaId={areaId}
          section={null}
          defaultDisplayOrder={nextDisplayOrder(selectedArea?.sections ?? [])}
        />
      ) : null}

      <DrawerForm
        open={mode === 'pick-section'}
        onOpenChange={(open) => (open ? undefined : close())}
        title="Which section?"
        description="Tables live inside a section — pick where this one sits."
        submitLabel="Continue"
        submitDisabled={!pickValue}
        onSubmit={() => startTable(pickValue)}
      >
        <Field label="Section" required>
          <select
            className={fieldInputClassName}
            value={pickValue}
            onChange={(event) => setPickValue(event.target.value)}
            required
          >
            <option value="">Select a section…</option>
            {sectionOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
      </DrawerForm>

      {mode === 'table' && sectionId ? (
        <TableDialog
          open
          onOpenChange={(open) => (open ? undefined : close())}
          branchId={branchId as string}
          sectionId={sectionId}
          table={null}
        />
      ) : null}
    </>
  ) : null

  return {
    canSetup: enabled,
    hasAreas: areas.length > 0,
    hasSections: sectionOptions.length > 0,
    openNewArea,
    openNewSection,
    openNewTable,
    dialogs,
  }
}

export function FloorSetupButtons({
  setup,
  showEditLayout = true,
  size = 'sm',
}: {
  setup: FloorSetupController
  showEditLayout?: boolean
  size?: 'sm' | 'default'
}) {
  if (!setup.canSetup) {
    return null
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size={size} variant="outline" onClick={setup.openNewArea}>
        <Plus /> New floor
      </Button>
      <Button
        size={size}
        variant="outline"
        onClick={() => setup.openNewSection()}
        disabled={!setup.hasAreas}
        title={setup.hasAreas ? undefined : 'Create a floor first'}
      >
        <Plus /> New section
      </Button>
      <Button
        size={size}
        onClick={() => setup.openNewTable()}
        disabled={!setup.hasSections}
        title={setup.hasSections ? undefined : 'Create a section first'}
      >
        <Plus /> New table
      </Button>
      {showEditLayout ? (
        <Button size={size} variant="ghost" asChild>
          <Link to="/restaurant/floor-plan">
            <LayoutGrid /> Edit layout
          </Link>
        </Button>
      ) : null}
    </div>
  )
}
