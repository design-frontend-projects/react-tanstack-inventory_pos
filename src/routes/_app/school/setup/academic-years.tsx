import { createFileRoute } from '@tanstack/react-router'
import { AcademicYearsScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/academic-years')({
  component: AcademicYearsPage,
})

function AcademicYearsPage() {
  return <AcademicYearsScreen />
}
