import { createFileRoute } from '@tanstack/react-router'
import { PosSettingsWorkspace } from '#/features/pos/settings/settings-workspace'

export const Route = createFileRoute('/_app/pos/settings')({
  component: PosSettingsPage,
})

function PosSettingsPage() {
  return <PosSettingsWorkspace />
}
