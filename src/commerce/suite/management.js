import {
  amount,
  choice,
  date,
  days,
  ensure,
  finance,
  get,
  records,
  required,
  selling,
  supply,
  total,
} from './core.js'
import { month } from './finance.js'
import { free } from './crm.js'
import { earnings } from '../performance.js'
import { addDays } from '../orders.js'
import { batchValue } from '../batches.js'
import { refreshHolds } from '../advanced/service.js'
import { upgrade } from '../schema.js'
export function branches(root) {
  return [root, ...(root.branches || [])]
}
export function atBranch(root, id) {
  return branches(root).find((b) => b.branchId === id) || root
}
export function updateBranch(root, active, result) {
  if (active === root) return result
  const updated = structuredClone(root)
  updated.branches[updated.branches.findIndex((b) => b.branchId === active.branchId)] = result
  refreshHolds(updated)
  updated.revision++
  return updated
}
export function newBranch(root, id, name, address, capital) {
  const { settings, products, suppliers, customers, agents, taxes, tenders, rewardPlan } = root
  const branch = structuredClone({
    revision: 0,
    sequence: root.sequence * 1000,
    branchId: id,
    branchName: name,
    tyreCategories: root.tyreCategories,
    settings: { ...settings, address, capital },
    products: products.map((p) => ({ ...p, shop: 0, depot: 0 })),
    suppliers,
    customers,
    agents,
    taxes,
    tenders,
    rewardPlan,
    docs: [],
    cash: [],
    ops: [],
    moves: [],
    returns: [],
    history: [],
    credit: [],
  })
  return upgrade(branch)
}
export function demand(db, today, window = 30, horizon = 30) {
  const since = addDays(today, 1 - window)
  const sales = db.docs.filter((d) => d.type === 'Sale' && d.status === 'Completed')
  return db.products
    .filter((p) => !p.verify && p.active)
    .map((p) => {
      let last = '',
        sold = 0
      for (const d of sales) {
        const l = d.lines.find((x) => x.id === p.id)
        if (!l) continue
        const day = d.completed || d.date
        if (day > last) last = day
        if (day >= since)
          sold +=
            l.qty -
            total(
              db.returns.filter((x) => x.doc === d.id && x.sku === p.id && x.status === 'Approved'),
              'qty',
            )
      }
      const stock = Math.max(0, free(db, p, today)),
        forecast = Math.ceil((sold * horizon) / window)
      const onOrder = total(
        db.docs.filter((x) => x.type === 'Purchase' && ['Ordered', 'Partial'].includes(x.status)),
        (d) =>
          total(
            d.lines.filter((l) => l.id === p.id),
            (l) => l.qty - l.received,
          ),
      )
      return {
        id: p.id,
        name: [p.brand, p.name, p.size].join(' '),
        last,
        sold,
        stock,
        forecast,
        onOrder,
        reorder: Math.max(0, forecast + p.min - stock - onOrder),
        value: batchValue(db, p.id),
        idle: last ? days(last, today) : null,
      }
    })
    .sort((a, b) => b.reorder - a.reorder || b.sold - a.sold)
}
export function supplierStats(db) {
  return db.suppliers.map((x) => {
    const docs = db.docs.filter((d) => d.type === 'Purchase' && d.status === 'Received' && d.party === x.id)
    const n = total(docs, (d) => total(d.lines, 'qty')),
      returns = total(
        records(db, 'supplierReturn').filter((r) => docs.some((d) => d.id === r.ref)),
        'qty',
      )
    const dated = docs.filter((d) => d.expiry)
    const reviews = records(db, 'rating').filter(
      (r) => r.supplier === x.id && docs.some((d) => d.id === r.po),
    )
    return {
      id: x.id,
      name: x.name,
      count: docs.length,
      cost: n ? Math.round(total(docs, (d) => d.total - (d.bill?.tax || 0)) / n) : 0,
      late: dated.length
        ? dated.filter((d) => (d.receivedOn || d.date) > d.expiry).length + '/' + dated.length
        : '—',
      returns: n ? ((100 * returns) / n).toFixed(1) + '%' : '—',
      rating: reviews.length ? (total(reviews, 'rating') / reviews.length).toFixed(1) + '/5' : '—',
    }
  })
}

// Approximate area anchors on a schematic, for grouping only.
export const areas = {
  Colombo: [68, 259],
  Gampaha: [75, 241],
  Kandy: [136, 230],
  Matale: [142, 197],
  Galle: [95, 333],
  Matara: [144, 340],
  Kelaniya: [71, 252],
  Negombo: [55, 225],
  Anuradhapura: [110, 139],
  Jaffna: [52, 31],
  Trincomalee: [179, 124],
  Batticaloa: [223, 200],
  Kurunegala: [98, 205],
  Puttalam: [60, 176],
  Badulla: [175, 255],
  Ratnapura: [110, 281],
  Hambantota: [194, 311],
  Vavuniya: [105, 98],
  Kalutara: [71, 293],
  Mannar: [49, 95],
  Ampara: [211, 248],
  Polonnaruwa: [163, 170],
  Kegalle: [103, 235],
  'Nuwara Eliya': [147, 258],
  Monaragala: [187, 274],
}
export function territory(db) {
  const data = new Map()
  for (const d of db.docs.filter((x) => x.type === 'Sale' && x.status === 'Completed')) {
    const key = d.area || db.customers.find((x) => x.id === d.party)?.address || 'Other'
    const row = data.get(key) || { name: key, orders: 0, value: 0, agents: new Set() }
    row.orders++
    row.value +=
      d.total +
      total(
        db.returns.filter((r) => r.doc === d.id && r.status === 'Approved'),
        'delta',
      )
    row.agents.add(db.agents.find((a) => a.id === d.agent)?.name || 'Counter')
    data.set(key, row)
  }
  return [...data.values()].sort((a, b) => b.value - a.value)
}
export const stops = (db, agent) =>
  db.docs.filter(
    (x) =>
      x.agent === agent && x.delivery === 'Delivery' && ['Placed', 'Confirmed', 'Ready'].includes(x.status),
  )
export function planRoute(db, agent, start) {
  const pending = stops(db, agent),
    out = []
  let p = areas[start] || areas.Colombo
  while (pending.length) {
    const distance = (x) => {
      const q = areas[x.area]
      return Array.isArray(q) ? Math.hypot(q[0] - p[0], q[1] - p[1]) : Infinity
    }
    pending.sort((a, b) => distance(a) - distance(b) || a.area.localeCompare(b.area))
    const next = pending.shift()
    out.push(next.id)
    if (Array.isArray(areas[next.area])) p = areas[next.area]
  }
  return out
}
export function payEstimate(db, id, period) {
  const x = get(records(db, 'employee'), id)
  const logs = records(db, 'attendance').filter((r) => r.employee === id && r.shift.startsWith(period))
  const overtime = total(logs, 'hours') * x.rate
  const commission = total(logs, 'commission')
  return {
    base: x.salary,
    days: logs.filter((l) => l.status === 'Present').length,
    leave: logs.filter((l) => l.status === 'Leave').length,
    overtime,
    commission,
    net: x.salary + overtime + commission,
  }
}
export const reportSources = {
  Purchases: ['Date', 'PO', 'Supplier', 'Status', 'Amount', 'Balance'],
  Returns: ['Date', 'Return', 'Invoice', 'Status', 'Amount'],
  'Agent earnings': ['Date', 'Agent', 'Month', 'Amount', 'Balance'],
  'Workshop jobs': ['Date', 'Job', 'Service', 'Status', 'Amount'],
  Sales: ['Date', 'Invoice', 'Customer', 'Channel', 'Area', 'Agent', 'Status', 'Amount', 'Balance'],
  Expenses: ['Date', 'Reference', 'Method', 'Category', 'Amount'],
  Inventory: ['SKU', 'Brand', 'Pattern', 'Size', 'Units', 'Value'],
}
export function reportRows(db, source) {
  if (source === 'Purchases')
    return db.docs
      .filter((d) => d.type === 'Purchase')
      .map((d) => [d.date, d.id, d.name, d.status, d.total, d.total - d.paid])
  if (source === 'Returns')
    return db.returns.map((r) => [r.resolved || r.date, r.id, r.doc, r.status, r.delta || 0])
  if (source === 'Workshop jobs')
    return records(db, 'job').map((r) => [r.completed || r.visit, r.id, r.service, r.status, r.amount || 0])
  if (source === 'Agent earnings') {
    const months = new Set([
      ...db.docs
        .filter((d) => d.agent)
        .map((d) => [d.completed || d.date, d.settled || d.date].sort()[1].slice(0, 7)),
      ...db.plans.map((r) => r.month),
      ...db.payouts.map((r) => r.month),
    ])
    return [...months].flatMap((m) =>
      db.agents.map((agent) => {
        const e = earnings(db, agent.id, m)
        const dt = e.lines
          .map((l) => get(db.docs, l.id))
          .map((d) => [d.completed || d.date, d.settled || d.date].sort()[1])
          .sort()
          .at(-1)
        return [dt || m + '-01', agent.name, m, e.commission + e.benefit, e.balance]
      }),
    )
  }
  if (source === 'Sales')
    return db.docs
      .filter((d) => d.type === 'Sale' && d.status !== 'Cancelled')
      .map((d) => [
        d.date,
        d.id,
        d.name,
        d.online ? 'Web' : 'Counter',
        d.area || 'Local',
        db.agents.find((x) => x.id === d.agent)?.name || 'Direct',
        d.status,
        d.total,
        d.total - d.paid,
      ])
  if (source === 'Expenses')
    return db.cash
      .filter((c) => c.category === 'Expense')
      .map((c) => [c.date, c.ref, c.method, c.note, -c.amount])
  return db.products.map((p) => [p.id, p.brand, p.name, p.size, p.shop + p.depot, batchValue(db, p.id)])
}
export const managementActions = {
  'Add branch': [
    [],
    ({ db, a, next }) => {
      const name = required(a.name)
      ensure(!db.branchId, 'Open head office to create a branch.')
      ensure(
        !branches(db).some((b) => (b.branchName || 'Colombo').toLowerCase() === name.toLowerCase()),
        'Choose a different branch name.',
      )
      const branch = newBranch(db, next('BR'), name, required(a.address), amount(a.capital, 0))
      ;(db.branches ??= []).push(branch)
      return { id: branch.branchId }
    },
  ],
  'Rate delivery': [
    supply,
    ({ db, a, rows, add }) => {
      const po = get(db.docs, a.po)
      ensure(
        po.type === 'Purchase' && po.status === 'Received' && !rows('rating').some((r) => r.po === po.id),
        'Choose an unrated delivery.',
      )
      return add('rating', {
        supplier: po.party,
        po: po.id,
        rating: amount(a.rating, 1, 5),
        note: required(a.note),
      })
    },
  ],
  'Save route': [
    selling,
    ({ db, a, add, day }) => {
      const ids = stops(db, a.agent).map((x) => x.id)
      ensure(
        ids.length && a.ids.length === ids.length && ids.every((id) => a.ids.includes(id)),
        'Open stops have changed. Refresh the route.',
      )
      a.ids.forEach((id, i) => {
        const d = get(db.docs, id)
        d.stop = i + 1
        d.routeDate = day
      })
      return add('route', { agent: a.agent, ids: a.ids, start: a.start }, 'RUN')
    },
  ],
  'Add employee': [
    [],
    ({ a, add }) =>
      add(
        'employee',
        {
          name: required(a.name),
          department: required(a.department),
          salary: amount(a.salary),
          rate: amount(a.rate, 0),
        },
        'EMP',
      ),
  ],
  Attendance: [
    finance,
    ({ a, rows, find, day, add, db }) => {
      const payrollLink = records(db, 'payLink').find((x) => x.employee === a.employee)
      ensure(
        !payrollLink ||
          !+a.commission ||
          !db.payouts.some((x) => x.agent === payrollLink.agent && String(a.shift).startsWith(x.month)),
        'Commission already paid to this agent.',
      )
      const employee = find('employee', a.employee).id,
        shift = date(a.shift, '1900-01-01', day)
      ensure(
        shift > db.closedThrough &&
          !rows('attendance').some((x) => x.employee === employee && x.shift === shift) &&
          !rows('payroll').some((x) => x.employee === employee && x.period === shift.slice(0, 7)),
        'Closed period, paid month or duplicate attendance.',
      )
      return add('attendance', {
        employee,
        shift,
        status: choice(a.status, ['Present', 'Leave', 'Absent']),
        hours: a.status === 'Present' ? amount(a.hours, 0, 24) : 0,
        commission: amount(a.commission, 0),
      })
    },
  ],
  'Pay salary': [
    [],
    ({ db, a, day, cash, rows, add }) => {
      const period = month(a.period),
        employee = a.employee
      ensure(
        period <= day.slice(0, 7) &&
          !rows('payroll').some((x) => x.employee === employee && x.period === period),
        'Choose an unpaid month through today.',
      )
      const slip = rows('slip').find(
        (x) => x.id === a.slip && x.employee === employee && x.period === period && x.status === 'Approved',
      )
      ensure(slip, 'Approve a matching payslip before payment.')
      ensure(
        JSON.stringify(payEstimate(db, employee, period)) === JSON.stringify(slip.base),
        'Attendance changed. Prepare a new slip.',
      )
      const r = add(
        'payroll',
        {
          employee,
          period,
          ...slip.base,
          slip: slip.id,
          additions: slip.additions,
          deductions: slip.deductions,
          net: slip.net,
        },
        'SAL',
      )
      cash(-slip.net, 'Expense', r.id, 'Bank transfer', 'Salaries')
      slip.status = 'Paid'
      slip.payout = r.id
      return r
    },
  ],
  'Save report': [
    finance,
    ({ a, add }) => {
      const source = choice(a.source, Object.keys(reportSources))
      ensure(a.columns.length && a.columns.every((k) => reportSources[source].includes(k)))
      return add(
        'report',
        {
          name: required(a.name),
          columns: a.columns,
          filter: a.filter,
          from: a.from,
          to: a.to,
          group: a.group,
          metric: a.metric,
          source,
        },
        'RPT',
      )
    },
  ],
}
