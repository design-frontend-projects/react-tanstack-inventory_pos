import { createFileRoute } from '@tanstack/react-router'
import { AnnouncementsScreen } from '#/features/school/communication-workspaces'

export const Route = createFileRoute('/_app/school/crm/announcements')({
  component: AnnouncementsPage,
})

function AnnouncementsPage() {
  return <AnnouncementsScreen />
}
