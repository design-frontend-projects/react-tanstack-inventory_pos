import { createFileRoute } from '@tanstack/react-router'
import { GuardiansScreen } from '#/features/school/student-workspaces'

export const Route = createFileRoute('/_app/school/students/guardians')({
  component: GuardiansPage,
})

function GuardiansPage() {
  return <GuardiansScreen />
}
