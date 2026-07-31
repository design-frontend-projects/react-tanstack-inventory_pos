import { createFileRoute } from '@tanstack/react-router'
import { PosDashboardWorkspace } from '#/features/pos/dashboard/dashboard-workspace'

export const Route = createFileRoute('/_app/pos/')({
  component: PosDashboardPage,
})

function PosDashboardPage() {
  return <PosDashboardWorkspace />
}
