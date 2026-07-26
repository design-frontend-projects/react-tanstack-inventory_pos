import { createFileRoute } from '@tanstack/react-router'
import { TeacherAssignmentsScreen } from '#/features/school/staff-workspaces'

export const Route = createFileRoute('/_app/school/hr/assignments')({
  component: TeacherAssignmentsPage,
})

function TeacherAssignmentsPage() {
  return <TeacherAssignmentsScreen />
}
