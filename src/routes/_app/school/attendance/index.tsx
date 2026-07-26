import { createFileRoute } from '@tanstack/react-router'
import { AttendanceRegisterScreen } from '#/features/school/attendance-workspaces'

export const Route = createFileRoute('/_app/school/attendance/')({
  component: AttendanceRegisterPage,
})

function AttendanceRegisterPage() {
  return <AttendanceRegisterScreen />
}
