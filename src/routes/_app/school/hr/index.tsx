import { createFileRoute } from '@tanstack/react-router'
import { SchoolStaffScreen } from '#/features/school/staff-workspaces'

export const Route = createFileRoute('/_app/school/hr/')({
  component: SchoolStaffPage,
})

function SchoolStaffPage() {
  return <SchoolStaffScreen />
}
