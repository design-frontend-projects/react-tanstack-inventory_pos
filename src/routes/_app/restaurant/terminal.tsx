import { createFileRoute } from '@tanstack/react-router'
import { CaptainTerminalWorkspace } from '#/features/restaurant/terminal/captain-terminal-workspace'

export const Route = createFileRoute('/_app/restaurant/terminal')({
  component: RestaurantTerminalPage,
})

function RestaurantTerminalPage() {
  return <CaptainTerminalWorkspace />
}
