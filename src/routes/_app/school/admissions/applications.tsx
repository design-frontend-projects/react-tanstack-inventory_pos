import { createFileRoute } from '@tanstack/react-router'
import { ApplicationsScreen } from '#/features/school/admissions-workspaces'

export const Route = createFileRoute('/_app/school/admissions/applications')({
  component: ApplicationsPage,
})

function ApplicationsPage() {
  return <ApplicationsScreen />
}
