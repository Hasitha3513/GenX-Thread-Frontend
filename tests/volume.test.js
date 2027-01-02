import assert from 'node:assert/strict'
import test from 'node:test'
import { filterMatches, groupPatterns, inventory } from '../src/catalogue.js'
import { ledger, trial } from '../src/commerce/books.js'

test('10,000 SKUs preserve price order, brand boundaries and variant order', (t) => {
  const items = Array.from({ length: 10000 }, (_, i) => ({
    ...inventory[0],
    id: 'SKU-' + i,
    name: 'Pattern ' + (i % 2500),
    brand: i < 5000 ? 'North' : 'South',
    price: 10000 - i,
  }))
  const start = performance.now()
  const sorted = filterMatches({ q: 'Pattern' }, items).sort((a, b) => a.price - b.price)
  const groups = groupPatterns(sorted)
  t.diagnostic('Inventory search, sort and grouping ms ' + (performance.now() - start).toFixed(1))
  assert.equal(groups.length, 5000)
  for (const [i, group] of groups.entries()) {
    const first = 9999 - i - (i >= 2500 ? 2500 : 0)
    assert.deepEqual(
      group.map((p) => p.id),
      ['SKU-' + first, 'SKU-' + (first - 2500)],
    )
  }
})

test('5,000 sales match deposits and same-day payments across a sorted ledger', (t) => {
  const docs = Array.from({ length: 5000 }, (_, i) => ({
    id: 'S-' + i,
    type: 'Sale',
    status: 'Completed',
    date: i % 2 ? '2026-03-02' : '2026-03-01',
    total: 100,
    lines: [{ qty: 2, cost: 30 }],
  }))
  const cash = docs.flatMap((d) => [
    { ref: d.id, category: 'Sales', date: '2026-02-28', amount: 30 },
    { ref: d.id, category: 'Sales', date: d.date, amount: 70 },
  ])
  const db = { docs, cash, returns: [], moves: [], journals: [] }
  const start = performance.now()
  const rows = ledger(db)
  const balances = trial(rows)
  t.diagnostic('Ledger posting, date sort and trial balance ms ' + (performance.now() - start).toFixed(1))
  assert.equal(rows.length, 25000)
  assert.ok(rows.every((r, i) => !i || rows[i - 1].date >= r.date))
  assert.equal(rows[0].ref, 'S-1')
  assert.equal(rows.filter((r) => r.note === 'Apply advances' && r.amount === 30).length, 5000)
  assert.equal(balances.find((r) => r.name === 'Cash & bank').debit, 500000)
  assert.equal(balances.find((r) => r.name === 'Sales').credit, 500000)
  for (const name of ['Trade receivables', 'Customer advances']) {
    const account = balances.find((r) => r.name === name)
    assert.equal(account.dr, account.cr)
  }
  assert.equal(ledger(db, '2026-03-01', '2026-03-01').length, 10000)
})
