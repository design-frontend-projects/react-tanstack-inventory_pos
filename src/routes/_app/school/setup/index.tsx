import { createFileRoute } from '@tanstack/react-router'
import { SchoolProfileScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/')({
  component: SetupPage,
})

function SetupPage() {
  return <SchoolProfileScreen />
}
