import { createFileRoute } from '@tanstack/react-router'
import { PlatformMarketplaceWorkspace } from '#/features/platform/marketplace-workspace'

export const Route = createFileRoute('/_platform/platform/marketplace')({
  component: PlatformMarketplacePage,
})

function PlatformMarketplacePage() {
  return <PlatformMarketplaceWorkspace />
}