import { createFileRoute } from '@tanstack/react-router'
import { SchoolInvoicesScreen } from '#/features/school/finance-workspaces'

export const Route = createFileRoute('/_app/school/finance/invoices')({
  component: SchoolInvoicesPage,
})

function SchoolInvoicesPage() {
  return <SchoolInvoicesScreen />
}
