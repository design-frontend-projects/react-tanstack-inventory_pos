import { createFileRoute } from '@tanstack/react-router'
import { GeographyWorkspace } from '#/features/lookups/geography-workspace'

export const Route = createFileRoute('/_app/settings/geography')({
  component: GeographyPage,
})

function GeographyPage() {
  return <GeographyWorkspace />
}
