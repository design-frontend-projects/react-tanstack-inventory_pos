import { createFileRoute } from '@tanstack/react-router'
import { SchoolOnboardingScreen } from '#/features/school/dashboard-workspaces'

export const Route = createFileRoute('/_app/school/onboarding')({
  component: OnboardingPage,
})

function OnboardingPage() {
  return <SchoolOnboardingScreen />
}
