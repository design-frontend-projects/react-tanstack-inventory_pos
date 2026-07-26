import { createFileRoute } from '@tanstack/react-router'
import { SchoolCampaignsScreen } from '#/features/school/communication-workspaces'

export const Route = createFileRoute('/_app/school/crm/campaigns')({
  component: SchoolCampaignsPage,
})

function SchoolCampaignsPage() {
  return <SchoolCampaignsScreen />
}
