import { createFileRoute } from '@tanstack/react-router'
import { CalendarScreen } from '#/features/school/setup-workspaces'

export const Route = createFileRoute('/_app/school/setup/calendar')({
  component: CalendarPage,
})

function CalendarPage() {
  return <CalendarScreen />
}
