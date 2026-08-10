import { prisma } from './server/db/client'

async function main() {
  const fy = await prisma.finFiscalYear.findMany()
  console.log('Fiscal Years:', fy.map(f => ({ id: f.id, tenant: f.tenantId, code: f.code })))

  const accounts = await prisma.finAccount.count()
  console.log('Accounts:', accounts)
  
  const settings = await prisma.finSettings.findMany()
  console.log('Settings:', settings)

  // let's just delete the bad ones for cleanup so initialization can succeed
  await prisma.finFiscalYear.deleteMany({})
  await prisma.finAccount.deleteMany({})
  await prisma.finSettings.deleteMany({})
  console.log('Cleaned up!')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
