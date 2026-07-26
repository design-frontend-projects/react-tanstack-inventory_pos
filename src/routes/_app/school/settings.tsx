import { createFileRoute } from '@tanstack/react-router'
import { SchoolSettingsScreen } from '#/features/school/dashboard-workspaces'

export const Route = createFileRoute('/_app/school/settings')({
  component: SettingsPage,
})

function SettingsPage() {
  return <SchoolSettingsScreen />
}
