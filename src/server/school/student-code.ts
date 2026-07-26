import { prisma } from '#/server/db/client'
import * as staffRepo from '#/server/repos/school-staff-repo'
import * as studentRepo from '#/server/repos/school-student-repo'
import type { PrismaClientLike } from '#/server/db/types'

// Sequential human-readable codes for students and staff. These are display
// identifiers (never used as keys), so a max-suffix scan is enough; the unique
// index on (tenant_id, student_code) is what actually prevents collisions, and
// callers run inside the enrollment transaction.

const PAD_WIDTH = 5

function nextSuffix(latest: string | null | undefined, prefix: string): number {
  if (!latest) {
    return 1
  }

  const suffix = latest.slice(prefix.length + 1)
  const parsed = Number.parseInt(suffix, 10)

  return Number.isFinite(parsed) ? parsed + 1 : 1
}

function format(prefix: string, sequence: number): string {
  return `${prefix}-${String(sequence).padStart(PAD_WIDTH, '0')}`
}

export async function nextStudentCode(
  tenantId: string,
  prefix: string,
  client: PrismaClientLike = prisma,
): Promise<string> {
  const latest = await studentRepo.findLatestStudentCode(
    tenantId,
    prefix,
    client,
  )

  return format(prefix, nextSuffix(latest?.studentCode, prefix))
}

export async function nextStaffCode(
  tenantId: string,
  prefix = 'STF',
  client: PrismaClientLike = prisma,
): Promise<string> {
  const latest = await staffRepo.findLatestStaffCode(tenantId, prefix, client)

  return format(prefix, nextSuffix(latest?.staffCode, prefix))
}
