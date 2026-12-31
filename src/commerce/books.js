import { recognition } from '../domain/rules/handover.ts'
import { active } from '../domain/operations/model.ts'
import { strictPurchase } from '../domain/rules/purchaseMatching.js'
import { costOf } from './batches.js'
export const journalAccounts = [
  'Operating expenses',
  'Accrued expenses',
  'Prepayments',
  'Other income',
  'Accrued income',
  'Equipment',
  'Accumulated depreciation',
  'Depreciation expense',
  'Owner equity',
]
export function journalImpact(db, from, to) {
  const pnl = ['Operating expenses', 'Other income', 'Depreciation expense']
  return db.journals
    .filter((j) => j.status === 'Posted' && j.date >= from && j.date <= to)
    .reduce((s, j) => s + (Number(pnl.includes(j.credit)) - Number(pnl.includes(j.debit))) * j.amount, 0)
}
const validDay = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s)
export function journalAction(db, a, user, day, next) {
  if (a.type === 'period') {
    if (db.yearEnd && (!a.through || a.through < db.yearEnd))
      throw Error('A closed financial year cannot be reopened here.')
    if (a.through && (!validDay(a.through) || a.through >= day))
      throw Error('Only previous days can be closed.')
    db.closedThrough = a.through || ''
    return {
      event: db.closedThrough ? 'Books closed through' : 'Books reopened',
      ref: db.closedThrough || day,
    }
  }
  if (a.type === 'journal') {
    if(active(db,'M08.01').some(t=>t.values.mode==='Control only'&&[a.debit,a.credit].some(name=>name?.toLowerCase()===t.values.account.toLowerCase())))throw Error('Control accounts cannot receive manual entries.')
    const { date, debit, credit } = a,
      amount = Number(a.amount),
      note = a.note?.trim()
    if (!validDay(date) || date > day || date <= db.closedThrough)
      throw Error('Choose an open posting date through today.')
    if (!journalAccounts.includes(debit) || !journalAccounts.includes(credit) || debit === credit)
      throw Error('Choose different journal accounts.')
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1e9 || !note)
      throw Error('Enter a positive whole amount and a narration.')
    const id = next('JV')
    db.journals.unshift({ id, date, user, debit, credit, note, amount, status: 'Pending' })
    return { event: 'Journal submitted', ref: id }
  }
  const j = db.journals.find((x) => x.id === a.id)
  if (!j || j.status !== 'Pending') throw Error('Journal unavailable.')
  if (a.approve && j.date <= db.closedThrough) throw Error('Posting date is closed.')
  j.status = a.approve ? 'Posted' : 'Rejected'
  j.reviewer = user
  j.reviewed = day
  return { event: 'Journal ' + j.status.toLowerCase(), ref: j.id }
}
// Paired debit/credit postings. Sales recognize revenue at handover, earlier receipts are advances.
export function ledger(db, from = '', to = '9999') {
  const rows = []
  function pair(date, ref, debit, credit, amount, note) {
    if (date < from || date > to || !amount) return
    if (amount < 0) [debit, credit] = [credit, debit]
    rows.push({ date, ref, debit, credit, amount: Math.abs(amount), note })
  }
  const pool = 'Cash & bank',
    ar = 'Trade receivables',
    ap = 'Trade payables',
    inventory = 'Inventory',
    advance = 'Customer advances'
  const levy = (date, id, value) => pair(date, id, 'Levy expense', 'Levy payable', value, 'Business levy')
  for (const d of db.docs) {
    if (d.type === 'Sale') {
      for (const item of recognition(d)) {
        pair(item.date, d.id, ar, 'Sales', item.net, d.name)
        pair(item.date, d.id, ar, 'Output tax', item.tax, d.name)
        pair(item.date, d.id, 'Cost of sales', inventory, item.cost, d.name)
        levy(item.date, d.id, item.levy)
      }
      if (d.status !== 'Completed') continue
      const date = d.completed || d.date
      if (d.gift) pair(date, d.id, 'Gift card liability', ar, d.gift.amount, d.gift.card)
      const prepaid = db.cash
        .filter((c) => c.ref === d.id && c.category === 'Sales' && c.date < date)
        .reduce((s, c) => s + c.amount, 0)
      pair(date, d.id, advance, ar, prepaid, 'Apply advances')
    }
    if (d.type === 'Purchase')
      for (const grn of d.receipts || []) {
        pair(grn.date, d.id, inventory, 'Goods received clearing', grn.value, grn.id)
        if (d.status === 'Received' && !strictPurchase(d))
          pair(d.receivedOn, d.id, 'Goods received clearing', inventory, grn.value, grn.id + ' · cleared')
      }
    if (d.type === 'Purchase' && d.status === 'Received' && !strictPurchase(d)) {
      const date = d.receivedOn || d.date,
        tax = d.bill?.tax || 0
      pair(date, d.id, inventory, ap, d.total - tax, d.name)
      pair(date, d.id, 'Input tax', ap, tax, d.name)
    }
  }
  for (const r of db.ops || []) {
    if (r.kind === 'supplierBill' && r.approvedOn) {
      const d = db.docs.find((x) => x.id === r.po)
      if (d && strictPurchase(d)) {
        pair(r.approvedOn, d.id, 'Goods received clearing', ap, r.base, r.bill)
        pair(r.approvedOn, d.id, 'Input tax', ap, r.tax, r.bill)
      }
    }
  }
  for (const c of db.cash) {
    const d = db.docs.find((x) => x.id === c.ref)
    const counter = {
      Sales: d?.status === 'Completed' && (d.completed || d.date) <= c.date ? ar : advance,
      Deposit: advance,
      'Gift funding': 'Gift card liability',
      'Supplier recovery': 'Supplier credits',
      'Supplier advance': 'Supplier advances',
      'Service purchase': ap,
      Cancellation: advance,
      Procurement: ap,
      Import: inventory,
      Asset: 'Equipment',
      'Asset disposal': 'Asset disposal clearing',
      Expense: 'Operating expenses',
      'Staff advance': 'Staff advances',
      'Payroll remittance': 'Payroll payable',
      'Other income': 'Other income',
    }[c.category]
    if (counter)
      pair(
        c.date,
        c.ref,
        c.method === 'Petty cash' && c.category === 'Expense' ? 'Petty cash' : pool,
        counter,
        c.amount,
        [c.method, c.note].filter(Boolean).join(' · '),
      )
  }
  for (const p of db.ops || [])
    if (p.kind === 'payroll' && p.hr) {
      pair(
        p.date,
        p.id,
        'Operating expenses',
        'Payroll payable',
        p.cost - p.net - p.recovery,
        'EPF, ETF and payroll withholdings',
      )
      pair(p.date, p.id, 'Operating expenses', 'Staff advances', p.recovery, 'Staff loan recovered')
    }
  for (const r of db.ops || [])
    if (r.kind === 'allocation') pair(r.date, r.doc, advance, ar, r.amount, 'Deposit ' + r.deposit)
  for (const r of db.ops || []) {
    if(r.kind==='supplierAdvanceAllocation'&&r.status==='Posted')pair(r.posted,r.document,ap,'Supplier advances',r.amount,r.advance)
    if(r.kind==='serviceInvoice'&&r.status==='Approved')pair(r.reviewed,r.id,'Operating expenses',ap,r.amount,r.reference)
  }
  for (const r of db.ops || [])
    if (r.kind === 'rma' && r.sent) {
      pair(r.sent, r.id, 'Supplier returns in transit', inventory, r.base, r.note)
      if (r.credited) {
        pair(r.credited, r.id, 'Supplier credits', 'Supplier returns in transit', r.base, r.credit)
        pair(r.credited, r.id, 'Supplier credits', 'Input tax', r.tax, r.credit)
      }
      if (r.target) pair(r.recovered, r.id, ap, 'Supplier credits', r.value, r.target)
    }
  // Transfers stay inside the business and do not enter cash flow or operating income.
  for (const v of db.vouchers || [])
    if (v.status === 'Posted' && ['Top-up', 'Return'].includes(v.source))
      pair(v.posted, v.id, 'Petty cash', pool, v.change, v.note)
  for (const r of db.returns.filter((r) => r.status === 'Approved')) {
    const date = r.resolved || r.date
    pair(date, r.id, pool, 'Sales', r.net ?? r.delta, 'Return or exchange')
    pair(date, r.id, pool, 'Output tax', r.tax, 'Return tax')
    if (r.credit) pair(date, r.id, pool, ar, r.credit, 'Offset unpaid invoice')
    if (r.giftRefund) pair(date, r.id, pool, 'Gift card liability', r.giftRefund, 'Restore gift balance')
    levy(date, r.id, r.levy)
    const original = db.docs.find((d) => d.id === r.doc)?.lines.find((l) => l.id === r.sku)
    const restored = r.restock ? (r.returnCost ?? (original?.cost || 0) * r.qty) : 0
    // An exchange leaves inventory on approval. A quarantined return comes
    // back at its original cost only on the later inspection release date.
    pair(date, r.id, 'Cost of sales', inventory, r.issueCost || 0, 'Exchange cost')
    pair(r.restockedOn || date, r.id, inventory, 'Cost of sales', restored, 'Return restocked')
  }
  for (const m of db.moves)
    if (m.reason === 'Branch transfer') {
      const value = m.transferValue ?? costOf(m.parts || [])
      pair(
        m.date,
        m.ref,
        'Branch clearing',
        inventory,
        m.qty < 0 ? value : -value,
        'Internal transfer · ' + m.id,
      )
    }
  for (const m of db.moves)
    if (m.ref === 'Adjustment' || (m.ref === m.sku && m.reason === 'Opening stock')) {
      const cost = costOf(m.parts || [])
      if (m.qty < 0) pair(m.date, m.id, 'Stock write-offs', inventory, cost, m.reason)
      else pair(m.date, m.id, inventory, 'Stock clearing', cost, m.reason)
    }
  for (const r of db.ops || [])
    if (r.kind === 'supplierReturn') pair(r.date, r.id, ap, inventory, r.amount, r.reason)
  for (const r of db.ops || []) {
    if (r.kind === 'opening') pair(r.asOf, r.id, r.debit, r.credit, r.amount, r.note)
    if (r.kind === 'depreciation')
      pair(r.date, r.id, 'Depreciation expense', 'Accumulated depreciation', r.amount, r.asset)
    if (r.kind === 'assetDisposal' && r.status === 'Posted') {
      pair(r.posted,r.id,'Asset disposal clearing','Equipment',r.cost,r.asset)
      pair(r.posted,r.id,'Accumulated depreciation','Asset disposal clearing',r.accumulated,r.asset)
      if(r.gain>=0)pair(r.posted,r.id,'Asset disposal clearing','Other income',r.gain,'Asset disposal gain')
      else pair(r.posted,r.id,'Operating expenses','Asset disposal clearing',-r.gain,'Asset disposal loss')
    }
  }
  for (const j of db.journals)
    if (j.status === 'Posted') pair(j.date, j.id, j.debit, j.credit, j.amount, j.note)
  return rows.sort((a, b) => b.date.localeCompare(a.date))
}
export function trial(rows) {
  const accounts = [...new Set(rows.flatMap((x) => [x.debit, x.credit]))].sort()
  return accounts.map((name) => {
    const dr = rows.filter((r) => r.debit === name).reduce((n, r) => n + r.amount, 0)
    const cr = rows.filter((r) => r.credit === name).reduce((n, r) => n + r.amount, 0)
    return { name, dr, cr, debit: Math.max(dr - cr, 0), credit: Math.max(cr - dr, 0) }
  })
}
