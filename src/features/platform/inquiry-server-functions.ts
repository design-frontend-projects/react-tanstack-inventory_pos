import { createServerFn } from '@tanstack/react-start'
import {
  inquiryConvertSchema,
  inquiryCreateSchema,
  inquiryListSchema,
  inquiryUpdateSchema,
  platformBaseSchema,
} from '#/features/platform/platform-validation'
import { getCurrentUserContext } from '#/server/auth/session'
import { requirePlatformPermission } from '#/server/auth/platform-guard'
import {
  convertInquiry,
  createInquiry,
  listInquiries,
  updateInquiry,
} from '#/server/platform/inquiry-service'

async function resolveContext(
  data: { accessToken: string },
  permission: string,
) {
  return requirePlatformPermission(
    await getCurrentUserContext({ accessToken: data.accessToken }),
    permission,
  )
}

export const listInquiriesServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: inquiryListSchema }))
  .handler(async ({ data }) => {
    await resolveContext(data, 'platform.inquiry_view')
    return listInquiries(data.input)
  })

export const createInquiryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: inquiryCreateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.inquiry_manage')
    return createInquiry(context, data.input)
  })

export const updateInquiryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: inquiryUpdateSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.inquiry_manage')
    return updateInquiry(context, data.input)
  })

export const convertInquiryServerFn = createServerFn({ method: 'POST' })
  .inputValidator(platformBaseSchema.extend({ input: inquiryConvertSchema }))
  .handler(async ({ data }) => {
    const context = await resolveContext(data, 'platform.inquiry_manage')
    return convertInquiry(context, data.input)
  })
