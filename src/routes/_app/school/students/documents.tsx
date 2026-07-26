import { createFileRoute } from '@tanstack/react-router'
import { StudentDocumentsScreen } from '#/features/school/student-workspaces'

export const Route = createFileRoute('/_app/school/students/documents')({
  component: StudentDocumentsPage,
})

function StudentDocumentsPage() {
  return <StudentDocumentsScreen />
}
