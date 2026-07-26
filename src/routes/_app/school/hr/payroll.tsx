import { createFileRoute } from '@tanstack/react-router'
import { SchoolPayrollScreen } from '#/features/school/staff-workspaces'

export const Route = createFileRoute('/_app/school/hr/payroll')({
  component: SchoolPayrollPage,
})

function SchoolPayrollPage() {
  return <SchoolPayrollScreen />
}
