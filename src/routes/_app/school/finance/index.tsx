import { createFileRoute } from '@tanstack/react-router'
import { SchoolFinanceDashboardScreen } from '#/features/school/finance-workspaces'

export const Route = createFileRoute('/_app/school/finance/')({
  component: SchoolFinanceDashboardPage,
})

function SchoolFinanceDashboardPage() {
  return <SchoolFinanceDashboardScreen />
}
