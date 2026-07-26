import { createFileRoute } from '@tanstack/react-router'
import { SchoolTicketsScreen } from '#/features/school/communication-workspaces'

export const Route = createFileRoute('/_app/school/crm/tickets')({
  component: SchoolTicketsPage,
})

function SchoolTicketsPage() {
  return <SchoolTicketsScreen />
}
