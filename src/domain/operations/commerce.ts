import {
  active,
  check,
  choice,
  clean,
  date,
  dated,
  distinct,
  F,
  get,
  group,
  I,
  link,
  number,
  S,
  sum,
  text,
  vnum as n,
  type DB,
  type Flow,
  type Source,
  type Ticket,
} from './model.ts'
const shop = group('Sales & receipts', S),
  product = link('product', 'Tyre'),
  customer = link('customer', 'Customer'),
  supplier = link('supplier', 'Supplier')
export function availableGifts(db: DB, party: string, day: string) {
  return active(db, 'M19.07')
    .filter((t) => t.values.customer === party && clean(t.values.end) >= day)
    .map((t) => {
      const invoices = db.docs.filter((x) => x.gift?.card === t.id)
      const used = sum(invoices, (x) => x.gift?.amount || 0)
      const restored = sum(
        db.returns.filter((x) => x.status === 'Approved' && invoices.some((d) => d.id === x.doc)),
        (x) => x.giftRefund || 0,
      )
      return { id: t.id, reference: t.reference, balance: n(t.values, 'value') - used + restored }
    })
    .filter((x) => x.balance > 0)
}
export function giftPayment(db: DB, party: string, day: string, id: unknown, amount: unknown) {
  if (!id && !amount) return 0
  const card = get(availableGifts(db, party, day), clean(id))
  const value = Number(amount)
  check(
    Number.isSafeInteger(value) && value > 0 && value <= card.balance,
    'Gift balance changed. Check the card and amount.',
  )
  return value
}
export function giftRestoration(d: Source, before: Source[], due: number) {
  return Math.min(due, Math.max(0, (d.gift?.amount || 0) - sum(before, (r) => r.giftRefund || 0)))
}
export const commerceFlows: Flow[] = [
  shop(
    'M17.03',
    'Contact activity',
    'Check current channel and topic consent for a follow-up. No external message is sent.',
    [
      customer,
      choice('topic', 'Topic', 'Service', 'Marketing', 'Orders'),
      choice('channel', 'Channel', 'SMS', 'Email', 'WhatsApp'),
      date('next', 'Next contact'),
      text('owner', 'Team'),
    ],
    ({ db, v, day }) => {
      const pref = db.ops.find((x) => x.kind === 'preference' && x.party === v.customer)
      check(
        pref &&
          'channel' in pref &&
          pref.channel === v.channel &&
          Reflect.get(pref, clean(v.topic)) === 'Yes' &&
          clean(v.next) >= day,
        'Check current consent, channel and date.',
      )
      return { Consent: pref.id, Next: clean(v.next) }
    },
  ),
  shop(
    'M18.09',
    'Supplier direct shipment',
    'Record proof of delivery and the agreed transfer of title without increasing on-site stock.',
    [
      supplier,
      customer,
      product,
      number('qty', 'Accepted units', 1, 999),
      number('cost', 'Supplier unit cost', 1),
      number('price', 'Customer unit price', 1),
      text('proof', 'Carrier proof'),
      date('handover', 'Accepted date'),
    ],
    ({ v, day, unique }) => {
      unique('proof')
      check(clean(v.handover) <= day, 'Proof cannot be future dated.')
      const qty = n(v, 'qty')
      return {
        Units: qty,
        Receivable: qty * n(v, 'price'),
        Payable: qty * n(v, 'cost'),
        Margin: qty * (n(v, 'price') - n(v, 'cost')),
      }
    },
    { roles: [...S, ...F], permanent: true },
  ),
  shop(
    'M19.06',
    'Offline till reconciliation',
    'Match an offline cash receipt to the posted POS sale. Unresolved requests prevent till closure.',
    [
      link('till', 'Open till'),
      link('sale', 'POS invoice'),
      text('device', 'Device ID'),
      number('sequence', 'Device sequence', 1),
      number('value', 'Receipt total', 1),
    ],
    ({ db, v, unique, active }) => {
      unique('sale')
      const bill = get(db.docs, v.sale)
      check(
        'shift' in bill && bill.shift === v.till && bill.total === n(v, 'value'),
        'Receipt amount or register differs from the invoice.',
      )
      const last = active('M19.06').find((x) => x.values.device === v.device)
      check(
        n(v, 'sequence') === (last ? n(last.values, 'sequence') : 0) + 1,
        'Missing or repeated device sequence.',
      )
      return { Invoice: bill.id, Total: bill.total }
    },
    { permanent: true, roles: [...S, ...F] },
  ),
  shop(
    'M19.07',
    'Gift card issue',
    'Approval records a demo bank receipt and creates a customer-bound balance for point of sale. No real transfer.',
    [
      customer,
      number('value', 'Card value · LKR', 1),
      date('end', 'Expires'),
      text('payment', 'Demo funding reference'),
    ],
    ({ v, day, unique }) => {
      unique('payment')
      check(clean(v.end) >= day, 'Card has expired.')
      return { Liability: n(v, 'value'), Customer: clean(v.customer) }
    },
    {
      roles: [...S, ...F],
      permanent: true,
      apply: ({ cash, v }, t) => cash(n(v, 'value'), 'Gift funding', t.id, 'Bank transfer', t.reference),
    },
  ),
  shop(
    'M20.03',
    'Gateway settlement',
    'Reconcile a local card receipt, processing fees and the bank settlement. Duplicate provider references are refused.',
    [
      link('receipt', 'Card receipt'),
      text('provider', 'Provider transaction'),
      number('fee', 'Fees'),
      number('net', 'Net deposit'),
    ],
    ({ db, v, unique }) => {
      unique('receipt')
      unique('provider')
      const r = get(db.cash, v.receipt)
      check(n(v, 'fee') + n(v, 'net') === r.amount, 'Gross must equal net plus fees.')
      return { Gross: r.amount, Net: n(v, 'net'), Fee: n(v, 'fee') }
    },
    { roles: F, permanent: true },
  ),
  shop(
    'M20.04',
    'Marketplace order match',
    'Associate an external marketplace key with one posted local sale and reconcile the channel total.',
    [
      link('sale', 'Sale'),
      text('market', 'Marketplace'),
      text('external', 'External order ID'),
      number('total', 'Channel total', 1),
    ],
    ({ active, unique, v, db }) => {
      unique('sale')
      distinct(
        active('M20.04').filter((x) => x.values.market === v.market),
        v,
        'external',
      )
      const sale = get(db.docs, v.sale)
      check(sale.total === n(v, 'total'), 'Order totals differ.')
      return { Invoice: sale.id, Total: sale.total }
    },
    { permanent: true },
  ),
  shop(
    'M20.06',
    'Chargeback dispute',
    'Hold further reimbursements during a card dispute. Close with the final resolution reference.',
    [
      link('receipt', 'Card receipt'),
      number('claimed', 'Disputed amount', 1),
      date('end', 'Evidence deadline'),
      text('notice', 'Dispute reference'),
    ],
    ({ v, day, db, unique }) => {
      unique('receipt')
      unique('notice')
      const r = get(db.cash, v.receipt)
      const adjustments = sum(
        db.returns.filter((x) => x.doc === r.ref && x.status === 'Approved'),
        (x) =>
          sum(
            db.cash.filter((c) => c.ref === x.id && c.method === 'Card demo'),
            (c) => Math.max(0, -Number(c.amount)),
          ),
      )
      check(
        n(v, 'claimed') <= Number(r.amount) - adjustments && clean(v.end) >= day,
        'Dispute exceeds the remaining receipt or deadline.',
      )
      return { Invoice: clean(r.ref), Claim: n(v, 'claimed') }
    },
    { roles: F },
  ),
  shop(
    'M34.01',
    'New product feasibility',
    'Estimate unit contribution and minimum viable demand before a design revision.',
    [
      text('concept', 'Concept'),
      number('price', 'Price', 1),
      number('cost', 'Variable cost'),
      number('fixed', 'Development spend'),
      number('units', 'Expected units', 1),
    ],
    ({ v, unique }) => {
      unique('concept')
      const margin = n(v, 'price') - n(v, 'cost')
      check(margin > 0, 'Non-positive contribution.')
      return {
        'Break-even units': Math.ceil(n(v, 'fixed') / margin),
        Result: n(v, 'units') * margin - n(v, 'fixed'),
      }
    },
    { roles: I },
  ),
  shop(
    'M34.02',
    'Design revisions',
    'Link a version to a reviewed concept and current tyre. Effective revisions cannot overlap.',
    [link('concept', 'Approved concept', 'M34.01'), product, text('revision', 'Drawing revision'), ...dated],
    ({ v, unique, active }) => {
      unique('revision')
      distinct(active('M34.02'), v, 'product', true)
      return { Revision: clean(v.revision), From: clean(v.start) }
    },
    { roles: I },
  ),
  shop(
    'M37.01',
    'Delegated buying mandate',
    'Limit a represented customer to one effective mandate per delegate. Does not issue login credentials.',
    [customer, text('delegate', 'Delegate ID'), number('ceiling', 'Maximum per order', 1), ...dated],
    ({ v, active }) => {
      distinct(
        active('M37.01').filter((x) => x.values.customer === v.customer),
        v,
        'delegate',
        true,
      )
      return { Through: clean(v.end), Ceiling: n(v, 'ceiling') }
    },
  ),
  shop(
    'M37.03',
    'Supplier response',
    'Reconcile supplier acknowledgement to an open purchase without exposing customer information.',
    [
      supplier,
      link('purchase', 'Purchase'),
      date('promised', 'Promised receipt'),
      number('value', 'Acknowledged order value', 1),
    ],
    ({ db, v, day, unique }) => {
      unique('purchase')
      const d = get(db.docs, v.purchase)
      check(
        d.party === v.supplier &&
          d.total === n(v, 'value') &&
          ['Ordered', 'Partial'].includes(d.status || '') &&
          clean(v.promised) >= day,
        'Verify supplier, commitment and promise date.',
      )
      return { Order: d.id, Promised: clean(v.promised) }
    },
    { roles: I },
  ),
]
export function heldBy(db: DB, flow: string, match: (t: Ticket) => boolean) {
  return db.ops.some(
    (r) =>
      r.kind === 'control' &&
      ['Pending', 'Approved'].includes(r.status || '') &&
      (r as Ticket).flow === flow &&
      match(r as Ticket),
  )
}
