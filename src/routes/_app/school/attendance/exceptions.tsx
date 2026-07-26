import { createFileRoute } from '@tanstack/react-router'
import { AttendanceExceptionsScreen } from '#/features/school/attendance-workspaces'

export const Route = createFileRoute('/_app/school/attendance/exceptions')({
  component: AttendanceExceptionsPage,
})

function AttendanceExceptionsPage() {
  return <AttendanceExceptionsScreen />
}
