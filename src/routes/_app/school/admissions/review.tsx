import { createFileRoute } from '@tanstack/react-router'
import { AdmissionReviewScreen } from '#/features/school/admissions-workspaces'

export const Route = createFileRoute('/_app/school/admissions/review')({
  component: AdmissionReviewPage,
})

function AdmissionReviewPage() {
  return <AdmissionReviewScreen />
}
