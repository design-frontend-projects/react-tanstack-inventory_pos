import { createFileRoute } from '@tanstack/react-router'
import { PosReportsWorkspace } from '#/features/pos/reports/reports-workspace'

export const Route = createFileRoute('/_app/pos/reports')({
  component: PosReportsPage,
})

function PosReportsPage() {
  return <PosReportsWorkspace />
}
