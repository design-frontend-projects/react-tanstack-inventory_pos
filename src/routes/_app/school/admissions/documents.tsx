import { createFileRoute } from '@tanstack/react-router'
import { DocumentVerificationScreen } from '#/features/school/admissions-workspaces'

export const Route = createFileRoute('/_app/school/admissions/documents')({
  component: AdmissionDocumentsPage,
})

function AdmissionDocumentsPage() {
  return <DocumentVerificationScreen />
}
