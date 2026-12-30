import { z } from 'zod'
import { device, currentBranch } from './browser'
import { companyCode } from '../../domain/rules/companyLogin'

const panel = z.enum(['summary', 'earnings', 'insights', 'cash', 'attention', 'recent'])
export type Panel = z.infer<typeof panel>
const layout = z.object({ hidden: z.array(panel).max(panel.options.length) }).strict()
export const dashboardKey = (user: string) =>
  ['genx', 'tread', companyCode, 'dashboard', '1', currentBranch(), user]
    .map((v) => encodeURIComponent(v))
    .join(':')
export function readDashboard(key: string): { hidden: Panel[]; error: boolean } {
  try {
    const saved = device.read(key)
    return { hidden: saved === null ? [] : layout.parse(JSON.parse(saved)).hidden, error: false }
  } catch {
    return { hidden: [], error: true }
  }
}
export function writeDashboard(key: string, hidden: Panel[]) {
  device.write(key, JSON.stringify(layout.parse({ hidden })))
}
