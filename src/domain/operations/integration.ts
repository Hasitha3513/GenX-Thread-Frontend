import {
  active,
  check,
  choice,
  clean,
  dated,
  distinct,
  F,
  get,
  group,
  I,
  link,
  memo,
  number,
  sum,
  text,
  vnum as n,
  type DB,
  type Flow,
  type Source,
} from './model.ts'
const integration = group('Exchange & assurance', F)
function parse(db: DB, raw: string) {
  const lines = raw.trim().split(/\r?\n/)
  check(
    lines.length > 1 && lines.length <= 101 && lines.shift()?.trim() === 'sku,price',
    'Use a sku,price header and 1–100 rows.',
  )
  const seen = new Set<string>()
  return lines.map((line, i) => {
    const [id, value, ...extra] = line.split(',').map((x) => x.trim())
    check(
      id &&
        value &&
        !extra.length &&
        /^\d+$/.test(value) &&
        Number(value) > 0 &&
        Number(value) <= 1e9 &&
        !seen.has(id),
      'Invalid or duplicate SKU at row ' + (i + 2) + '.',
    )
    const p = get(db.products, id)
    check(
      p.active && Number(p.price) > 0 && Number(value) >= Number(p.cost),
      'Use active priced products and prices at or above current cost.',
    )
    seen.add(id)
    return { p, price: Number(value) }
  })
}
type EventRecord = Source & {
  kind: 'outbound'
  topic: string
  client: string
  revision: number
  state: string
}
export function enqueue(db: DB, a: { type: string; op?: string }, ref: string, day: string) {
  const topic =
    ['Sale', 'checkout', 'convert', 'route'].includes(a.type) || a.op === 'POS sale'
      ? 'Orders'
      : ['stock', 'receive', 'move', 'product'].includes(a.type)
        ? 'Inventory'
        : ''
  if (!topic || !db.ops) return
  for (const t of active(db, 'M33.01')) {
    if (t.values.scope !== topic || clean(t.values.start) > day || clean(t.values.end) < day) continue
    const identity = active(db, 'M02.06').find((x) => x.id === t.values.identity)
    if (
      !identity ||
      !db.ops.some((x) => x.kind === 'employee' && x.id === identity.values.employee && !x.exit)
    )
      continue
    const revision = Number(db.revision || 0) + 1
    const id = 'EVENT-' + (db.branchId || 'HQ') + '-' + revision + '-' + t.id
    if (db.ops.some((x) => x.id === id)) continue
    const row: EventRecord = {
      id,
      kind: 'outbound',
      topic,
      client: t.id,
      ref,
      revision,
      date: day,
      state: 'Queued',
      name: topic + ' · ' + ref,
    }
    db.ops.unshift(row)
  }
}
export function validBatchReport(db: DB) {
  const inconsistent = db.products.filter((p) => {
    const b = db.batches.filter((x) => x.sku === p.id)
    return ['shop', 'depot'].some(
      (k) =>
        sum(b, (x) => Number(k === 'shop' ? x.shop : x.depot)) !== Number(k === 'shop' ? p.shop : p.depot),
    )
  })
  return {
    Products: db.products.length,
    Batches: db.batches.length,
    'Unreconciled SKUs': inconsistent.length,
    'Stock value': sum(db.batches, (x) => (Number(x.shop) + Number(x.depot)) * Number(x.cost)),
  }
}
export const integrationFlows: Flow[] = [
  integration(
    'M31.06',
    'Audit evidence',
    'Record a redacted event range and source counts. Field values and payroll notes are excluded.',
    [...dated, text('purpose', 'Review purpose'), text('custodian', 'Evidence custodian')],
    ({ db, v, day }) => {
      check(clean(v.end) <= day, 'Audit through today only.')
      const events = (db.audit || []).filter(
        (x) => x.date >= clean(v.start) && x.date <= clean(v.end) && !x.event.includes(' · M31.06 '),
      )
      check(events.length, 'No matching audit entries.')
      return {
        Events: events.length,
        First: clean(events.at(-1)?.ref),
        Last: clean(events[0]?.ref),
        Scope: 'Local rolling history',
      }
    },
    { permanent: true },
  ),
  integration(
    'M31.07',
    'Recovery exercise',
    'Confirm the most recent tested local backup and record measured recovery against the agreed objective.',
    [
      number('target', 'Target minutes', 1),
      number('actual', 'Observed minutes', 1),
      text('evidence', 'Drill reference'),
    ],
    ({ db, v, unique }) => {
      unique('evidence')
      const copy = db.snapshots?.find((x) => x.tested)
      check(copy && copy.tested, 'Run Test restore on a snapshot first.')
      return {
        Snapshot: copy.day,
        Verified: copy.tested,
        Variance: n(v, 'actual') - n(v, 'target'),
        Outcome: n(v, 'actual') <= n(v, 'target') ? 'Met' : 'Corrective action needed',
      }
    },
  ),
  integration(
    'M32.03',
    'Trading snapshot',
    'Freeze net sales, cost of sales and posted activity for a dated interval. Changed results require a new submission.',
    [...dated, text('owner', 'Report owner')],
    ({ v, day, ledger }) => {
      check(clean(v.end) <= day, 'Future reporting dates are unavailable.')
      const rows = ledger(clean(v.start), clean(v.end))
      const net = (name: string) =>
        sum(rows, (r) => (Number(r.credit === name) - Number(r.debit === name)) * r.amount)
      return {
        Entries: rows.length,
        'Net sales': net('Sales'),
        'Cost of sales': -net('Cost of sales'),
        'Gross profit': net('Sales') + net('Cost of sales'),
      }
    },
    { permanent: true },
  ),
  integration(
    'M32.05',
    'Stock lineage',
    'Reconcile physical batch quantities to the product register. Reject a failed refresh and retain the last verified snapshot.',
    [text('source', 'Extract reference'), number('rows', 'Expected product count', 1)],
    ({ db, v, unique }) => {
      unique('source')
      const result = validBatchReport(db)
      check(
        !result['Unreconciled SKUs'] && result.Products === n(v, 'rows'),
        'Stock reconciliation failed. Keep the previous snapshot.',
      )
      return result
    },
    { roles: [...F, ...I], permanent: true },
  ),
  integration(
    'M33.01',
    'Client scope',
    'Connect an approved service identity to a local event queue. Only references are recorded. No live network access.',
    [
      link('identity', 'Service identity', 'M02.06'),
      choice('scope', 'Scope', 'Orders', 'Inventory'),
      ...dated,
    ],
    ({ active, v, day }) => {
      const identity = get(active('M02.06'), v.identity)
      check(
        identity.values.scope === v.scope &&
          clean(identity.values.start) <= clean(v.start) &&
          clean(identity.values.end) >= clean(v.end) &&
          clean(v.end) >= day,
        'Request exceeds the service identity scope or validity.',
      )
      distinct(active('M33.01'), v, 'identity', true)
      return { Client: identity.reference, Topic: clean(v.scope) }
    },
  ),
  integration(
    'M33.02',
    'Inbound event',
    'Deduplicate local event acknowledgements by client and message ID. This does not verify an external signature.',
    [
      link('client', 'Client', 'M33.01'),
      text('event', 'Provider event ID'),
      link('document', 'Source document'),
      text('proof', 'Verification receipt'),
    ],
    ({ v, day, active, db }) => {
      const client = get(active('M33.01'), v.client)
      check(
        active('M02.06').some((x) => x.id === client.values.identity) &&
          clean(client.values.start) <= day &&
          clean(client.values.end) >= day,
        'Client grant expired or revoked.',
      )
      distinct(
        active('M33.02').filter((x) => x.values.client === v.client),
        v,
        'event',
      )
      const d = get(db.docs, v.document)
      check(
        (client.values.scope === 'Orders' && d.type === 'Sale') ||
          (client.values.scope === 'Inventory' && d.type === 'Purchase'),
        'Event outside grant.',
      )
      return { Document: d.id, State: clean(d.status) }
    },
    { permanent: true },
  ),
  integration(
    'M33.03',
    'Price CSV import',
    'Paste sku,price and one whole LKR price per row. Review current and proposed values before applying the entire batch.',
    [text('source', 'Source file reference'), memo('csv', 'CSV · sku,price')],
    ({ db, v, unique }) => {
      unique('source')
      const rows = parse(db, clean(v.csv, 4000))
      return {
        Products: rows.length,
        Before: sum(rows, (x) => Number(x.p.price)),
        After: sum(rows, (x) => x.price),
        Changes: rows.map((x) => x.p.id + ' ' + x.p.price + ' → ' + x.price).join(', '),
      }
    },
    {
      roles: I,
      permanent: true,
      apply: ({ db, v }) => {
        for (const x of parse(db, clean(v.csv, 4000))) x.p.price = x.price
      },
    },
  ),
  integration(
    'M33.04',
    'Adapter cursor',
    'Advance an import checkpoint only against a posted bank or imported time record.',
    [
      choice('stream', 'Source', 'Bank', 'Clock'),
      text('source', 'Local import record ID'),
      number('cursor', 'Previous cursor'),
      number('next', 'New cursor', 1),
    ],
    ({ db, active, v, unique }) => {
      unique('source')
      const previous = active('M33.04').find((x) => x.values.stream === v.stream)
      const doc = get(db.ops, v.source)
      check(
        v.stream === 'Bank' ? doc.kind === 'bank' : doc.kind === 'clockImport' && doc.status === 'Imported',
        'Select a posted source of the correct type.',
      )
      check(
        n(v, 'cursor') === (previous ? n(previous.values, 'next') : 0) && n(v, 'next') > n(v, 'cursor'),
        'Checkpoint changed or repeated.',
      )
      return { Stream: clean(v.stream), Cursor: n(v, 'next') }
    },
    { permanent: true },
  ),
  integration(
    'M33.06',
    'Outbound acknowledgements',
    'Resolve a queued event locally. A failed attempt stays available for retry with the same ID.',
    [
      link('outbound', 'Unresolved outbound event'),
      choice('outcome', 'Result', 'Acknowledged', 'Retry'),
      text('receipt', 'Attempt ID'),
    ],
    ({ db, v, unique, active }) => {
      unique('receipt')
      const event = get(db.ops, v.outbound) as EventRecord
      check(event.state !== 'Acknowledged', 'Event already acknowledged.')
      return {
        Source: clean(event.ref),
        Topic: event.topic,
        Attempt: 1 + active('M33.06').filter((t) => t.values.outbound === v.outbound).length,
      }
    },
    {
      permanent: true,
      apply: ({ db, v }) => {
        const event = get(db.ops, v.outbound) as EventRecord
        event.state = clean(v.outcome)
      },
    },
  ),
  integration(
    'M33.07',
    'Interface cutover',
    'Require a newer version, verified consumer tests and a rollback reference before recording a migration.',
    [
      link('client', 'Client', 'M33.01'),
      number('version', 'Target version', 1),
      number('consumers', 'Consumers', 1),
      number('passed', 'Compatibility checks passed', 1),
      text('rollback', 'Rollback evidence'),
    ],
    ({ active, v }) => {
      const prior = active('M33.07').find((x) => x.values.client === v.client)
      check(
        n(v, 'version') > (prior ? n(prior.values, 'version') : 0) && n(v, 'passed') === n(v, 'consumers'),
        'Check the version and all consumers.',
      )
      return { From: prior ? n(prior.values, 'version') : 0, To: n(v, 'version') }
    },
    { permanent: true },
  ),
]
