import { createFileRoute } from '@tanstack/react-router'
import { LookupsWorkspace } from '#/features/lookups/lookups-workspace'

export const Route = createFileRoute('/_app/settings/lookups')({
  component: LookupsPage,
})

function LookupsPage() {
  return <LookupsWorkspace />
}
