import { createFileRoute } from '@tanstack/react-router'
import { PosShiftReportsWorkspace } from '#/features/pos/shift-reports/shift-reports-workspace'

export const Route = createFileRoute('/_app/pos/shift-reports')({
  component: PosShiftReportsPage,
})

function PosShiftReportsPage() {
  return <PosShiftReportsWorkspace />
}
