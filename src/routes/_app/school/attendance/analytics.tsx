import { createFileRoute } from '@tanstack/react-router'
import { AttendanceAnalyticsScreen } from '#/features/school/attendance-workspaces'

export const Route = createFileRoute('/_app/school/attendance/analytics')({
  component: AttendanceAnalyticsPage,
})

function AttendanceAnalyticsPage() {
  return <AttendanceAnalyticsScreen />
}
