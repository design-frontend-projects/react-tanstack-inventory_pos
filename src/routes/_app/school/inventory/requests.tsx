import { createFileRoute } from '@tanstack/react-router'
import { SchoolPurchaseRequestsScreen } from '#/features/school/inventory-workspaces'

export const Route = createFileRoute('/_app/school/inventory/requests')({
  component: SchoolPurchaseRequestsPage,
})

function SchoolPurchaseRequestsPage() {
  return <SchoolPurchaseRequestsScreen />
}
