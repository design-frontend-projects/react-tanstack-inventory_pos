import { createFileRoute } from '@tanstack/react-router'
import { ParentMessagesScreen } from '#/features/school/communication-workspaces'

export const Route = createFileRoute('/_app/school/crm/')({
  component: ParentMessagesPage,
})

function ParentMessagesPage() {
  return <ParentMessagesScreen />
}
