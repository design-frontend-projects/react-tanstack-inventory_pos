import { createFileRoute } from '@tanstack/react-router'
import { SchoolAssetsScreen } from '#/features/school/inventory-workspaces'

export const Route = createFileRoute('/_app/school/inventory/assets')({
  component: SchoolAssetsPage,
})

function SchoolAssetsPage() {
  return <SchoolAssetsScreen />
}
