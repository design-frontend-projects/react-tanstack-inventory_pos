import { createFileRoute } from '@tanstack/react-router'
import { SchoolPaymentsScreen } from '#/features/school/finance-workspaces'

export const Route = createFileRoute('/_app/school/finance/payments')({
  component: SchoolPaymentsPage,
})

function SchoolPaymentsPage() {
  return <SchoolPaymentsScreen />
}
