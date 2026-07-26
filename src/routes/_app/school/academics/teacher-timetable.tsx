import { createFileRoute } from '@tanstack/react-router'
import { TeacherTimetableScreen } from '#/features/school/academics-workspaces'

export const Route = createFileRoute(
  '/_app/school/academics/teacher-timetable',
)({
  component: TeacherTimetablePage,
})

function TeacherTimetablePage() {
  return <TeacherTimetableScreen />
}
