import { createFileRoute } from '@tanstack/react-router'
import { PlatformGeographyWorkspace } from '#/features/platform/geography-workspace'

export const Route = createFileRoute('/_platform/platform/geography')({
  component: PlatformGeographyPage,
})

function PlatformGeographyPage() {
  return <PlatformGeographyWorkspace />
}
