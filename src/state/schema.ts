import { z } from 'zod'

const memberSchema = z.object({
  name: z.string(),
  current_age: z.number(),
  role: z.enum(['primary', 'partner', 'dependent']),
  retirement_age: z.number().optional(),
  longevity_age: z.number().optional(),
  birth_year: z.number().optional(),
})

export const planSchema = z
  .object({
    id: z.string(),
    household: z.object({
      id: z.string(),
      primary_client_name: z.string(),
      members: z.array(memberSchema).min(1),
      partner_name: z.string().optional(),
      meeting_date: z.string().optional(),
    }),
    goals: z.array(z.object({ id: z.string(), name: z.string(), annual_amount: z.number() }).passthrough()),
    income_streams: z.array(z.unknown()).optional(),
    spending: z.object({
      baseline_annual: z.number(),
      survivor_spending_percent: z.number(),
    }).passthrough(),
    assumptions: z.object({
      real_return: z.number(),
      volatility: z.number(),
      inflation: z.number(),
      longevity_default: z.number(),
    }).passthrough(),
    asset_buckets: z.array(z.unknown()).optional(),
    accounts: z.array(z.unknown()).optional(),
  })
  .passthrough()
  .refine(
    (plan) => Array.isArray(plan.asset_buckets) || Array.isArray(plan.accounts),
    'A plan needs accounts or the older account buckets.',
  )

export const clientBookSchema = z.object({
  version: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  clients: z.array(
    z.object({
      id: z.string(),
      plan: planSchema,
    }),
  ),
  activeClientId: z.string().nullable(),
})

export function validationMessage(error: z.ZodError): string {
  const first = error.issues[0]
  if (!first) return 'The file could not be read as a planning export.'
  const path = first.path.length > 0 ? first.path.join(' ') : 'file'
  return `The ${path} entry is not valid. ${first.message}`
}
