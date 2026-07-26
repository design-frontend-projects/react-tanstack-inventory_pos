import { createFileRoute } from '@tanstack/react-router'
import { StudentsScreen } from '#/features/school/student-workspaces'

export const Route = createFileRoute('/_app/school/students/')({
  component: StudentsPage,
})

function StudentsPage() {
  return <StudentsScreen />
}
