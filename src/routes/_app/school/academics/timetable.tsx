import { createFileRoute } from '@tanstack/react-router'
import { TimetableScreen } from '#/features/school/academics-workspaces'

export const Route = createFileRoute('/_app/school/academics/timetable')({
  component: TimetablePage,
})

function TimetablePage() {
  return <TimetableScreen />
}
