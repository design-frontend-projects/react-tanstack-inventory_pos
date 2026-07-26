import { createFileRoute } from '@tanstack/react-router'
import { OperationsAnalyticsScreen } from '#/features/school/dashboard-workspaces'

export const Route = createFileRoute('/_app/school/reports/operations')({
  component: ReportsOperationsPage,
})

function ReportsOperationsPage() {
  return <OperationsAnalyticsScreen />
}
