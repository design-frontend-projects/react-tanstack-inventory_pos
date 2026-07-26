import { createFileRoute } from '@tanstack/react-router'
import { StaffContractsScreen } from '#/features/school/staff-workspaces'

export const Route = createFileRoute('/_app/school/hr/contracts')({
  component: StaffContractsPage,
})

function StaffContractsPage() {
  return <StaffContractsScreen />
}
