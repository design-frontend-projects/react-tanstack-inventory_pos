import { createFileRoute } from '@tanstack/react-router'
import { RoomTimetableScreen } from '#/features/school/academics-workspaces'

export const Route = createFileRoute('/_app/school/academics/room-timetable')({
  component: RoomTimetablePage,
})

function RoomTimetablePage() {
  return <RoomTimetableScreen />
}
