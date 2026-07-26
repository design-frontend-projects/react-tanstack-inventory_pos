import { createFileRoute } from '@tanstack/react-router'
import { MessageTemplatesScreen } from '#/features/school/communication-workspaces'

export const Route = createFileRoute('/_app/school/crm/templates')({
  component: MessageTemplatesPage,
})

function MessageTemplatesPage() {
  return <MessageTemplatesScreen />
}
