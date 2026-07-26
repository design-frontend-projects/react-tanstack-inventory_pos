import { createFileRoute } from '@tanstack/react-router'
import { AcademicAnalyticsScreen } from '#/features/school/dashboard-workspaces'

export const Route = createFileRoute('/_app/school/reports/academics')({
  component: ReportsAcademicsPage,
})

function ReportsAcademicsPage() {
  return <AcademicAnalyticsScreen />
}
