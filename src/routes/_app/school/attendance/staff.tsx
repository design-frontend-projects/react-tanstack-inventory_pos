import { createFileRoute } from '@tanstack/react-router'
import { StaffAttendanceScreen } from '#/features/school/attendance-workspaces'

export const Route = createFileRoute('/_app/school/attendance/staff')({
  component: StaffAttendancePage,
})

function StaffAttendancePage() {
  return <StaffAttendanceScreen />
}
