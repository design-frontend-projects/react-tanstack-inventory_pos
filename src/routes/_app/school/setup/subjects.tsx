import { createFileRoute } from '@tanstack/react-router'
import { SubjectsScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/subjects')({
  component: SubjectsPage,
})

function SubjectsPage() {
  return <SubjectsScreen />
}
