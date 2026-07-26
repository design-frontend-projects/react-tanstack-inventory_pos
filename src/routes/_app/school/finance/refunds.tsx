import { createFileRoute } from '@tanstack/react-router'
import { SchoolRefundsScreen } from '#/features/school/finance-workspaces'

export const Route = createFileRoute('/_app/school/finance/refunds')({
  component: SchoolRefundsPage,
})

function SchoolRefundsPage() {
  return <SchoolRefundsScreen />
}
