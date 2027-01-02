import { z } from 'zod'
import { device } from './browser'

const text = z.string().trim().min(1)
const receipts = z.array(
  z
    .object({
      type: z.literal('route'),
      step: z.literal('Deliver'),
      offline: z.literal(true),
      branch: text,
      operator: text,
      id: text,
      requestId: text,
      version: z.number().int().nonnegative(),
      collected: z.union([z.number().finite().nonnegative(), z.string().regex(/^\d+$/)]),
      note: text,
      review: z.boolean().optional(),
      code: z.string().optional(),
      signature: z.string().optional(),
    })
    .strict(),
)

export function readOutbox(key: string, branch: string, operator: string) {
  let raw: string | null = null
  try {
    raw = device.read(key)
    const rows = receipts.parse(JSON.parse(raw ?? '[]'))
    if (
      rows.every((r) => r.branch === branch && r.operator === operator) &&
      new Set(rows.map((r) => r.requestId)).size === rows.length
    )
      return { raw, rows }
  } catch {
    // The delivery queue must never fall back to workspace recovery.
  }
  return { raw, rows: null }
}
