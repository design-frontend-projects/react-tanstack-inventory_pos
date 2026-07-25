import { createFileRoute } from '@tanstack/react-router'
import { PlatformNotificationsWorkspace } from '#/features/platform/notifications-workspace'

export const Route = createFileRoute('/_platform/platform/notifications')({
  component: PlatformNotificationsPage,
})

function PlatformNotificationsPage() {
  return <PlatformNotificationsWorkspace />
}