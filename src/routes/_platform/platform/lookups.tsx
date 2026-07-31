import { createFileRoute } from '@tanstack/react-router'
import { PlatformLookupsWorkspace } from '#/features/platform/lookups-workspace'

export const Route = createFileRoute('/_platform/platform/lookups')({
  component: PlatformLookupsPage,
})

function PlatformLookupsPage() {
  return <PlatformLookupsWorkspace />
}
