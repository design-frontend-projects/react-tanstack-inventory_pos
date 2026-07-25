import { createFileRoute } from '@tanstack/react-router'
import { PlatformSubscriptionDetailWorkspace } from '#/features/platform/subscription-detail-workspace'

export const Route = createFileRoute(
  '/_platform/platform/subscriptions_/$subscriptionId',
)({
  component: PlatformSubscriptionDetailPage,
})

function PlatformSubscriptionDetailPage() {
  const { subscriptionId } = Route.useParams()

  return (
    <PlatformSubscriptionDetailWorkspace subscriptionId={subscriptionId} />
  )
}
