import { createFileRoute } from '@tanstack/react-router'
import { SchoolStockIssuesScreen } from '#/features/school/inventory-workspaces'

export const Route = createFileRoute('/_app/school/inventory/')({
  component: SchoolStockIssuesPage,
})

function SchoolStockIssuesPage() {
  return <SchoolStockIssuesScreen />
}
