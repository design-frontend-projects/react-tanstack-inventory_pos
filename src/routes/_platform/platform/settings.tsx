import { createFileRoute } from '@tanstack/react-router'
import { PlatformSettingsWorkspace } from '#/features/platform/settings-workspace'

export const Route = createFileRoute('/_platform/platform/settings')({
  component: PlatformSettingsPage,
})

function PlatformSettingsPage() {
  return <PlatformSettingsWorkspace />
}