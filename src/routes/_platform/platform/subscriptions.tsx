import { createFileRoute } from '@tanstack/react-router'
import { PlatformSubscriptionsWorkspace } from '#/features/platform/subscriptions-workspace'

export const Route = createFileRoute('/_platform/platform/subscriptions')({
  component: PlatformSubscriptionsPage,
})

function PlatformSubscriptionsPage() {
  return <PlatformSubscriptionsWorkspace />
}