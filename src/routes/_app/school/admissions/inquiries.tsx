import { createFileRoute } from '@tanstack/react-router'
import { InquiriesScreen } from '#/features/school/admissions-workspaces'

export const Route = createFileRoute('/_app/school/admissions/inquiries')({
  component: InquiriesPage,
})

function InquiriesPage() {
  return <InquiriesScreen />
}
