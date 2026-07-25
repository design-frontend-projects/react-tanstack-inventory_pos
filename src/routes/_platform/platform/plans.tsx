import { createFileRoute } from '@tanstack/react-router'
import { PlatformPlansWorkspace } from '#/features/platform/plans-workspace'

export const Route = createFileRoute('/_platform/platform/plans')({
  component: PlatformPlansPage,
})

function PlatformPlansPage() {
  return <PlatformPlansWorkspace />
}