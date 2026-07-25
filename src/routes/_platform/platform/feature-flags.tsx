import { createFileRoute } from '@tanstack/react-router'
import { PlatformFeatureFlagsWorkspace } from '#/features/platform/feature-flags-workspace'

export const Route = createFileRoute('/_platform/platform/feature-flags')({
  component: PlatformFeatureFlagsPage,
})

function PlatformFeatureFlagsPage() {
  return <PlatformFeatureFlagsWorkspace />
}