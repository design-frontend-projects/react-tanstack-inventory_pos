import { createFileRoute } from '@tanstack/react-router'
import { SchoolPerformanceScreen } from '#/features/school/dashboard-workspaces'

export const Route = createFileRoute('/_app/school/reports/')({
  component: ReportsPage,
})

function ReportsPage() {
  return <SchoolPerformanceScreen />
}
