// Immutable local handover slices. Keep the fee and any cumulative rounding residual for completion.
type Charge = { id: string; kind: string; amount: number }
type Line = {
  id: string
  qty: number
  price: number
  cost: number
  issueCost?: number
  parts?: { qty: number; cost: number }[]
}
type Slice = { date: string; net: number; cost: number; charges: Charge[]; tax: number; levy: number }
type Sale = {
  status: string
  date: string
  completed?: string
  total: number
  lines: Line[]
  bill?: { base: number; discount?: number; tax?: number; charges?: Charge[] }
  trips?: { sku: string; qty: number; posting?: Slice }[]
}
function slice(date: string, net: number, cost: number, charges: Charge[]): Slice {
  const sum = (levy: boolean) =>
    charges.filter((x) => (x.kind === 'Levy') === levy).reduce((n, x) => n + x.amount, 0)
  return { date, net, cost, charges, tax: sum(false), levy: sum(true) }
}
export function onHandover(d: Sale, line: Line, qty: number, date: string) {
  const taken = (d.trips || []).filter((x) => x.sku === line.id).reduce((n, x) => n + x.qty, 0)
  const base = d.bill?.base ?? 0
  const start =
    d.lines.slice(0, d.lines.indexOf(line)).reduce((n, x) => n + x.price * x.qty, 0) + taken * line.price
  const share = (amount: number) =>
    base ? Math.round(amount * ((start + qty * line.price) / base)) - Math.round(amount * (start / base)) : 0
  let skip = taken,
    left = qty,
    cost = 0
  for (const part of line.parts || []) {
    const used = Math.min(part.qty, skip)
    skip -= used
    const count = Math.min(left, part.qty - used)
    cost += count * part.cost
    left -= count
  }
  if (left && line.parts?.length) throw Error('Issue allocations no longer cover this delivery.')
  return slice(
    date,
    qty * line.price - share(d.bill?.discount || 0),
    cost + left * line.cost,
    (d.bill?.charges || []).map((x) => ({ ...x, amount: share(x.amount) })),
  )
}
export function recognition(d: Sale): Slice[] {
  const posted = (d.trips || []).flatMap((x) => (x.posting ? [x.posting] : []))
  if (d.status !== 'Completed') return posted
  const charges = (d.bill?.charges || []).map((x, i) => ({
    ...x,
    amount: x.amount - posted.reduce((n, row) => n + (row.charges[i]?.amount ?? 0), 0),
  }))
  const net = d.total - (d.bill?.tax || 0) - posted.reduce((n, x) => n + x.net, 0)
  const cost =
    d.lines.reduce((n, l) => n + (l.issueCost ?? l.qty * l.cost), 0) - posted.reduce((n, x) => n + x.cost, 0)
  return [...posted, slice(d.completed || d.date, net, cost, charges)]
}
