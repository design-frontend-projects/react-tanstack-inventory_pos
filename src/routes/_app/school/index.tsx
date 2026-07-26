import { createFileRoute } from '@tanstack/react-router'
import { SchoolDashboardScreen } from '#/features/school/dashboard-workspaces'

export const Route = createFileRoute('/_app/school/')({
  component: DashboardPage,
})

function DashboardPage() {
  return <SchoolDashboardScreen />
}
