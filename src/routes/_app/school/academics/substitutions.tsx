import { createFileRoute } from '@tanstack/react-router'
import { SubstitutionsScreen } from '#/features/school/academics-workspaces'

export const Route = createFileRoute('/_app/school/academics/substitutions')({
  component: SubstitutionsPage,
})

function SubstitutionsPage() {
  return <SubstitutionsScreen />
}
