import { createFileRoute } from '@tanstack/react-router'
import { ItemUsageScreen } from '#/features/school/inventory-workspaces'

export const Route = createFileRoute('/_app/school/inventory/usage')({
  component: ItemUsagePage,
})

function ItemUsagePage() {
  return <ItemUsageScreen />
}
