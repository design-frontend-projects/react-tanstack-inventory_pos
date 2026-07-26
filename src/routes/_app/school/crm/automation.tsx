import { createFileRoute } from '@tanstack/react-router'
import { NotificationRulesScreen } from '#/features/school/communication-workspaces'

export const Route = createFileRoute('/_app/school/crm/automation')({
  component: NotificationRulesPage,
})

function NotificationRulesPage() {
  return <NotificationRulesScreen />
}
