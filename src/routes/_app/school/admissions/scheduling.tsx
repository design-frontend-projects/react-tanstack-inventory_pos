import { createFileRoute } from '@tanstack/react-router'
import { AdmissionSchedulingScreen } from '#/features/school/admissions-workspaces'

export const Route = createFileRoute('/_app/school/admissions/scheduling')({
  component: AdmissionSchedulingPage,
})

function AdmissionSchedulingPage() {
  return <AdmissionSchedulingScreen />
}
