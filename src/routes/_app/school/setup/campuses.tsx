import { createFileRoute } from '@tanstack/react-router'
import { CampusesScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/campuses')({
  component: CampusesPage,
})

function CampusesPage() {
  return <CampusesScreen />
}
