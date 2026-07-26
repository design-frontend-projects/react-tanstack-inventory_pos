import { createFileRoute } from '@tanstack/react-router'
import { SchoolFinanceReportsScreen } from '#/features/school/finance-workspaces'

export const Route = createFileRoute('/_app/school/finance/reports')({
  component: SchoolFinanceReportsPage,
})

function SchoolFinanceReportsPage() {
  return <SchoolFinanceReportsScreen />
}
