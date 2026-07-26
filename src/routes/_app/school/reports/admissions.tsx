import { createFileRoute } from '@tanstack/react-router'
import { AdmissionsFunnelScreen } from '#/features/school/dashboard-workspaces'

export const Route = createFileRoute('/_app/school/reports/admissions')({
  component: ReportsAdmissionsPage,
})

function ReportsAdmissionsPage() {
  return <AdmissionsFunnelScreen />
}
