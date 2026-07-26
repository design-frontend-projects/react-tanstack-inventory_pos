import { createFileRoute } from '@tanstack/react-router'
import { ClassesScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/classes')({
  component: ClassesPage,
})

function ClassesPage() {
  return <ClassesScreen />
}
