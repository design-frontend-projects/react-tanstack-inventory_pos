import { createFileRoute } from '@tanstack/react-router'
import { AdmissionsPipelineScreen } from '#/features/school/admissions-workspaces'

export const Route = createFileRoute('/_app/school/admissions/')({
  component: AdmissionsPipelinePage,
})

function AdmissionsPipelinePage() {
  return <AdmissionsPipelineScreen />
}
