import { createFileRoute } from '@tanstack/react-router'
import { StaffLeaveScreen } from '#/features/school/staff-workspaces'

export const Route = createFileRoute('/_app/school/hr/leave')({
  component: StaffLeavePage,
})

function StaffLeavePage() {
  return <StaffLeaveScreen />
}
