import { createFileRoute } from '@tanstack/react-router'
import { StudentTransfersScreen } from '#/features/school/student-workspaces'

export const Route = createFileRoute('/_app/school/students/transfers')({
  component: StudentTransfersPage,
})

function StudentTransfersPage() {
  return <StudentTransfersScreen />
}
