import { createFileRoute } from '@tanstack/react-router'
import { EnrolledStudentsScreen } from '#/features/school/admissions-workspaces'

export const Route = createFileRoute('/_app/school/admissions/enrolled')({
  component: EnrolledPage,
})

function EnrolledPage() {
  return <EnrolledStudentsScreen />
}
