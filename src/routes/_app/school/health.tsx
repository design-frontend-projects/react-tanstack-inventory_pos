import { createFileRoute } from '@tanstack/react-router'
import { HealthNotesScreen } from '#/features/school/services-workspaces'

export const Route = createFileRoute('/_app/school/health')({
  component: HealthNotesPage,
})

function HealthNotesPage() {
  return <HealthNotesScreen />
}
