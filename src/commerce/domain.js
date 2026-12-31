import { giftRestoration, heldBy } from '../domain/operations/commerce.ts'
import { convertUnit } from '../domain/operations/posting.ts'
import { enqueue } from '../domain/operations/integration.ts'
import { active as activeControls } from '../domain/operations/model.ts'
import { checkDispatch } from '../domain/operations/logistics.ts'
import { onHandover } from '../domain/rules/handover.ts'
import { approvedBeneficiary } from '../domain/rules/supplierSettlement.ts'
import { strictPurchase, purchaseLiability, purchasePayable } from '../domain/rules/purchaseMatching.js'
import { properties, batchInfo } from './tyres/actions.js'
import { batchBlocked, visibleGroup } from '../tyreProfile.js'
import { checkPickup } from './review/shop.js'
import { refreshHolds } from './advanced/service.js'
import { conflict } from './advanced/offline.js'
import { bulkCheckout } from './advanced/engagement.js'
import { remaining, trip, refreshCode } from './advanced/trade.js'
import { checkOperator, trace } from './advanced/shared.js'
import { free, waitingHold, priceFor, syncCRM, companyFor, recallDeficits } from './suite/crm.js'
import { saveCalendar } from '../seasons/calendar.js'
import { checkPurchaseTerms } from './advanced/procurement.js'
import { gate, belowFloor, marginSnapshot, policies, costCentres } from './suite/finance.js'
import { receiveUnits, cancelUnits } from './suite/returnUnits.js'
import { issueUnits, validateUnits } from './suite/stock.js'
import { operation } from './suite/actions.js'
import { drawer } from './suite/counter.js'
import { inventory, unknown, machines } from '../catalogue.js'

import { authorize, canVerifyTransfer } from './access.js'
export { permit } from './access.js'
import { effectiveTaxes, bill, adjustment, configureTax } from './billing.js'
import {
  isTransferOrder,
  awaitingTransfer,
  configureTenders,
  track,
  paymentChoices,
  terms,
  pickupBlock,
  canConvertPickup,
  creditDue,
  collectAtDoor,
} from './orders.js'
import { pettyAction } from './petty.js'
import { configureStatements } from './statements.js'
import { journalAction } from './books.js'
import { wallet, redeemLimit, configurePlan, syncRewards } from './rewards.js'
import { earnings } from './performance.js'
import { upgrade } from './schema.js'
import { allocate, costOf, batchValue } from './batches.js'
// Business dates use Sri Lanka time regardless of the device time zone.
export const dateKey = (offset = 0) =>
  new Date(Date.now() + 19800000 + offset * 86400000).toISOString().slice(0, 10)
import { sum } from '../domain/rules/sum.js'
export { sum }
export const total = (lines) => sum(lines, (l) => l.qty * l.price)
export const money = (n) => 'Rs. ' + Number(n).toLocaleString('en-US')
export const label = (p) =>
  [p.brand, p.name, '·', p.size, p.rating === unknown ? '' : p.rating].join(' ').trim()
export const item = (db, id) => db.products.find((p) => p.id === id)
export const stock = (p) => p.shop + p.depot
export const sellable = (p) => !!p && p.active && !p.verify && p.price > 0
export const alerts = (db) =>
  db.products
    .filter((p) => sellable(p) && free(db, p, dateKey()) <= p.min)
    .sort((a, b) => stock(a) - stock(b))
export const methods = ['Cash', 'Bank transfer', 'Card demo']
export const held = (c) => ['Pending', 'Deposited'].includes(c.status)
export const payable = (db, d) =>
  openBalance(d) -
  sum(
    db.cheques.filter((c) => c.doc === d.id && held(c)),
    (c) => c.amount,
  )
export const openBalance = (d) =>
  d.status === 'Cancelled' || d.type === 'Quote' ? 0 : purchaseLiability(d) - d.paid
export const stages = ['Placed', 'Confirmed', 'Ready', 'Completed']
export const unitsLeft = (db, d, l) =>
  l.qty -
  sum(
    db.returns.filter((r) => r.doc === d.id && r.sku === l.id && r.status !== 'Rejected'),
    (r) => r.qty,
  )
export const profile = {
  hr: { name: 'People desk', role: 'HR', password: 'Demo123' },
  accounts: { name: 'Accounts desk', role: 'Accounts', password: 'Demo123' },
  admin: { name: 'Store manager', role: 'Manager', password: 'Demo123' },
  sales: { name: 'Sales desk', role: 'Sales', password: 'Demo123' },
  stock: { name: 'Stock desk', role: 'Inventory', password: 'Demo123' },
  customer: { name: 'Nimal Perera', role: 'Customer', password: 'Demo123' },
}
export const matchesDemo = (id, pwd) => Object.hasOwn(profile, id) && profile[id].password === pwd
export const staff = (u) => u && u.role !== 'Customer'
export const areas = (db) => [...new Set(db.agents.filter((x) => x.active).flatMap((x) => x.areas))].sort()
export const assigned = (db) =>
  db.docs.filter((d) => d.type === 'Sale' && d.delivery === 'Delivery' && d.status !== 'Cancelled')
const check = (ok, error) => {
  if (!ok) throw Error(error)
}
const number = (v, min = 1, max = 1000000000) => {
  const n = Number(v)
  check(
    v !== '' && Number.isSafeInteger(n) && n >= min && n <= max,
    'Enter a whole number between ' + min + ' and ' + max + '.',
  )
  return n
}
const required = (s) => {
  check(typeof s === 'string' && s.trim(), 'Complete the required fields.')
  return s.trim()
}
const locate = (arr, id) => {
  const match = arr.find((x) => x.id === id)
  check(match, 'Record not found.')
  return match
}
const prefix = { Purchase: 'PO', Quote: 'QT', Sale: 'INV' }
// Mutate only a new seed or a transaction-local copy. Failed operations never publish partial changes.
function submitApproval(db, u, a, day, reason, margin) {
  const duplicate = db.ops.some(
    (x) =>
      x.kind === 'approval' &&
      x.status === 'Pending' &&
      x.user === u.id &&
      JSON.stringify(x.action) === JSON.stringify(a),
  )
  check(!duplicate, 'This request is already awaiting review.')
  const id = 'AUTH-' + ++db.sequence
  db.ops.unshift({
    id,
    date: day,
    user: u.id,
    role: u.role,
    kind: 'approval',
    reason,
    status: 'Pending',
    action: structuredClone(a),
    margin,
  })
  db.history.unshift({
    id: 'LOG-' + ++db.sequence,
    event: reason + ' submitted',
    ref: id,
    date: day,
    user: u.id,
  })
  return id
}
function post(db, u, a, day, approved = false) {
  upgrade(db)
  const type = a.type
  checkOperator(db, u, a, day)
  authorize(db, u, a)
  const next = (code) => code + '-' + ++db.sequence
  const user = u.id
  // A website change has no accounting date, inventory mutation or loyalty posting.
  if (type === 'seasonSettings') {
    check(!db.branchId, 'The customer website uses the shared workspace calendar.')
    const { calendar, event, ref } = saveCalendar(db.seasonCalendar, a, next)
    db.seasonCalendar = calendar
    db.history.unshift({ id: next('LOG'), event, ref, date: day, user })
    return ref
  }
  const accessChange =
    type === 'operation' &&
    ['Add employee login', 'Change employee access', 'Disable self service', 'Enable self service', 'Record employment end', 'Set module entitlement', 'Open access review', 'Decide access review', 'Cancel access review', 'Register document control', 'Place document hold', 'Release document hold', 'Request document disposal review', 'Decide document disposal review', 'Open privacy request', 'Review privacy request', 'Record privacy response delivery', 'Return privacy request for re-review', 'Submit risk and mitigation', 'Review risk assessment', 'Submit mitigation evidence', 'Review mitigation evidence', 'Open audit finding', 'Submit finding correction', 'Retest audit finding'].includes(
      a.op,
    )
  check(day > db.closedThrough || type === 'period' || accessChange, 'Accounting period closed.')
  const shortage = recallDeficits(db, day)
  const reason = !approved && gate(db, u, a, day)
  if (reason) return submitApproval(db, u, a, day, reason)

  const cash = (amount, category, ref, method = 'Cash', note = '') => {
    if (amount) {
      const shift = method === 'Cash' && !note.startsWith('Collected on delivery') && drawer(db, user)
      db.cash.unshift({
        id: next('TX'),
        date: day,
        amount,
        category,
        ref,
        method,
        note,
        user,
        ...(shift
          ? { shift: shift.id }
          : method === 'Cash'
            ? { desk: note.startsWith('Collected on delivery') ? 'Courier' : 'Front desk' }
            : {}),
      })
    }
  }
  function addCheque(d, amount, data) {
    const bank = required(data.bank),
      code = required(data.chequeNo)
    check(
      !db.cheques.some(
        (c) => c.bank.toLowerCase() === bank.toLowerCase() && c.code.toLowerCase() === code.toLowerCase(),
      ),
      'Cheque already registered at this bank.',
    )
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(data.due) &&
        Number.isFinite(Date.parse(data.due)) &&
        new Date(data.due).toISOString().startsWith(data.due),
      'Enter the cheque date.',
    )
    db.cheques.unshift({
      id: next('CHQ'),
      doc: d.id,
      name: d.name,
      code,
      bank,
      amount,
      due: data.due,
      date: day,
      status: 'Pending',
    })
  }
  function move(p, qty, reason, ref, place = 'shop', options = {}) {
    check(['shop', 'depot'].includes(place), 'Choose a location.')
    check(p[place] + qty >= 0, 'Insufficient stock for ' + label(p) + '.')
    const parts = allocate(db, p, qty, place, ref, day, next, options)
    p[place] += qty
    db.moves.unshift({
      id: next('MV'),
      date: day,
      sku: p.id,
      label: label(p),
      qty,
      place,
      reason,
      ref,
      parts,
      balance: stock(p),
      user,
    })
    return parts
  }
  function take(p, qty, reason, ref, line) {
    if (waitingHold(db, p.id, day) > 0) check(qty <= free(db, p, day), 'Stock reserved for a backorder.')
    check(stock(p) >= qty, 'Only ' + stock(p) + ' available for ' + label(p) + '.')
    const held = db.batches.filter((b) => b.sku === p.id && batchBlocked(b))
    check(
      stock(p) - sum(held, (b) => b.shop + b.depot) >= qty,
      'Batch recall blocks this quantity. Check quality holds too.',
    )
    const counter = Math.min(p.shop - sum(held, (b) => b.shop), qty)
    const parts = []
    if (counter) parts.push(...move(p, -counter, reason, ref))
    if (counter < qty) parts.push(...move(p, counter - qty, reason, ref, 'depot'))
    line.parts = parts
    line.issueCost = costOf(parts)
    return { shop: counter, depot: qty - counter }
  }
  function make(kind, src) {
    const online = type === 'checkout',
      buy = kind === 'Purchase'
    const quote = online && src.quote ? locate(db.docs, src.quote) : null
    if (quote) {
      check(
        !src.deal &&
          !src.bulk &&
          !+src.redeem &&
          quote.type === 'Quote' &&
          quote.party === user &&
          quote.signoff?.total === quote.total &&
          quote.status === 'Open' &&
          quote.expiry >= day &&
          quote.lines.length === src.lines?.length &&
          quote.lines.every((l, i) => ['id', 'price', 'qty'].every((k) => l[k] === src.lines[i][k])),
        'Accepted quotation changed or unavailable.',
      )
    }
    const bulk = online && src.bulk ? bulkCheckout(db, src, user, day) : null
    const deal = online && src.deal ? locate(db.deals, src.deal) : null
    if (deal) {
      if (deal.company) check(companyFor(db, user)?.id === deal.company, 'Company membership changed.')
      check(
        deal.party === user && deal.status === 'Accepted' && deal.expiry >= day,
        'Agreement is unavailable or expired.',
      )
      check(
        src.lines?.length === 1 && src.lines[0].id === deal.sku && src.lines[0].qty === deal.qty,
        'Use the agreed tyre and quantity.',
      )
    }
    const seen = new Set()
    check(src.lines?.length, 'Add at least one tyre.')
    const lines = src.lines.map((l) => {
      const p = locate(db.products, l.id)
      if (online) check(visibleGroup(db, p), 'This category is currently hidden from the store.')
      check(!seen.has(l.id), 'Combine duplicate tyre lines.')
      seen.add(l.id)
      check(sellable(p), 'This tyre needs confirmation. Choose a different tyre.')
      if (online && !quote)
        check(
          l.price === Math.min(deal?.price ?? p.price, priceFor(db, p, user, day, !!bulk)),
          'A price changed. Review your basket.',
        )
      return {
        id: l.id,
        qty: number(l.qty, 1, 999),
        label: label(p),
        cost: p.cost,
        ...(buy ? convertUnit(db,l,day) : {}),
        price: online ? l.price : number(l.price ?? (buy ? p.cost : p.price)),
        received: 0,
      }
    })
    const id = next(prefix[kind]),
      date = day
    const delivery = online && src.delivery === 'Delivery'
    const member = wallet(db, online ? user : src.party, day)
    const redeemed = online ? number(src.redeem ?? 0, 0, redeemLimit(db, member, total(lines))) : 0
    check(!redeemed || redeemed >= db.rewardPlan.minimum, 'Check the minimum points required.')
    const routePlan = delivery ? freight(db, src.area || 'Other', lines, src.lift === 'Yes') : null
    const fee = delivery && !member.free ? routePlan.fee : 0
    const invoice = quote
      ? quote.bill
      : type === 'convert'
        ? src.bill || bill(lines, [])
        : bill(
            lines,
            effectiveTaxes(db, day),
            buy,
            redeemed + (type === 'operation' && a.op === 'POS sale' ? src.tradeIn || 0 : 0),
          )
    const amount = number(invoice.grand + fee, 1, 1000000000000)
    if (online && src.expectedTotal != null)
      check(src.expectedTotal === amount, 'The total changed. Review the order.')
    const party = buy
      ? locate(db.suppliers, src.party)
      : online
        ? { id: user, name: required(src.name) }
        : locate(db.customers, src.party)
    if (!online && !buy && !src.source) {
      const alias = activeControls(db, 'M03.11').find(x=>x.values.old===party.id)
      check(!alias, 'Select the surviving customer record '+alias?.values.keep+' instead.')
    }
    if (online) {
      check(u.role === 'Customer', 'Sign in as a customer to check out.')
      check(
        /^\+?[\d ()-]{7,19}$/.test(required(src.phone)) && src.phone.replace(/\D/g, '').length >= 7,
        'Enter a valid phone number.',
      )
      if (delivery) required(src.address)
      upsert(db.customers, {
        id: user,
        name: party.name,
        phone: src.phone,
        address: src.address || db.customers.find((c) => c.id === user)?.address || '',
        email: src.email || '',
      })
    }
    const method = src.method || 'On account'
    if (online) {
      check(['Delivery', 'Pickup'].includes(src.delivery), 'Choose delivery or pickup.')
      check(
        paymentChoices(src.delivery, db.tenders).some(([key]) => key === method),
        'Choose a checkout method.',
      )
    }
    const giftTender = type==='operation' && a.op==='POS sale' && method==='Gift card'
    const paid = kind === 'Sale' && (methods.includes(method)||giftTender) ? amount : 0
    const status = online ? 'Placed' : kind === 'Sale' ? 'Completed' : buy ? 'Draft' : 'Open'
    const doc = {
      id,
      type: kind,
      status,
      lines,
      party: party.id,
      name: party.name,
      date,
      fee,
      bill: invoice,
      total: amount,
      paid,
      method,
      originalMethod: method,
      user,
      online,
      phone: online ? src.phone : party.phone,
      address: delivery ? src.address : '',
      delivery: online ? src.delivery : 'Counter',
      note: src.note || '',
      expiry: src.expiry || '',
      source: src.source || '',
      issuedParties: {
        issuer: { name: db.settings.name, address: db.settings.address, phone: db.settings.phone },
        party: { name: party.name, address: online ? src.address || '' : party.address || '', phone: online ? src.phone : party.phone || '' },
      },
      ...(buy ? { costCentre: src.costCentre || 'Operations', ...(src.agreement ? { agreement: src.agreement } : {}) } : {}),
      ...(buy ? { matching: 'Strict', matchedTotal: 0 } : {}),
    }
    if (buy) {
      check(costCentres.includes(doc.costCentre), 'Select a valid cost centre.')
      checkPurchaseTerms(db, doc, day, false)
    }
    if (quote) {
      doc.source = quote.id
      quote.invoice = id
      quote.status = 'Converted'
    }
    if (online && !delivery) Object.assign(doc, checkPickup(db, src, day))
    if (online) {
      if (method === 'Credit') doc.dueDate = creditDue(db, user, amount, day)
      if (method === 'Transfer pending') doc.bankReference = required(src.bankReference)
      track(doc, day)
    }
    if (kind === 'Quote') check(doc.expiry >= day, 'Set a valid quotation expiry date.')
    if (kind === 'Sale') {
      if (db.rewardPlan.active) {
        doc.rewardRule = { unit: member.unit, bonus: member.bonus, tier: member.tier }
        doc.redeemed = redeemed
      }
      for (const l of lines) {
        const hold = db.ops.find(
          (x) =>
            x.kind === 'backorder' &&
            x.party === doc.party &&
            x.sku === l.id &&
            x.status === 'Ready' &&
            x.until >= day,
        )
        if (hold) {
          hold.qty -= Math.min(l.qty, hold.qty)
          if (!hold.qty)
            Object.assign(hold, { status: 'Closed', invoice: id, qty: hold.originalQty || l.qty })
        }
      }
      for (const l of lines)
        l.issued = take(item(db, l.id), l.qty, online ? 'Online order' : 'Counter sale', id, l)
      if (!online) {
        check(giftTender || db.tenders.counter.includes(method), 'Invalid sale method.')
        if (method === 'On account') doc.dueDate = creditDue(db, party.id, amount, day)
      }
      issueUnits(db, doc, a.op === 'POS sale' ? a.lines : [])
      if (method === 'Cheque') addCheque(doc, amount, src)
      if (delivery) {
        doc.plan = {
          ...routePlan,
          fee,
          window: routePlan.zone ? required(src.window) : src.window || '',
          lift: src.lift === 'Yes',
        }
        doc.area = src.area || 'Other'
        check(doc.area === 'Other' || areas(db).includes(doc.area), 'Select a current service area.')
        doc.agent = db.agents.find((x) => x.active && x.areas.includes(doc.area))?.id || ''
        doc.route = doc.agent ? 'Assigned' : 'Unassigned'
      } else if (!online && src.agent) {
        const rep = locate(db.agents, src.agent)
        check(rep.active, 'Inactive agent.')
        doc.agent = rep.id
      }
      if (status === 'Completed') doc.completed = day
      if (type !== 'operation' || a.op !== 'POS sale') cash(paid, 'Sales', id, method)
    }
    if (deal) {
      deal.status = 'Ordered'
      deal.order = id
      doc.source = deal.id
    }
    if (bulk) {
      bulk.status = 'Ordered'
      bulk.order = doc.id
      doc.source = bulk.id
    }
    db.docs.unshift(doc)
    return doc
  }
  function upsert(arr, row) {
    const index = arr.findIndex((x) => x.id === row.id)
    if (index >= 0) arr[index] = { ...arr[index], ...row }
    else arr.unshift(row)
    return row.id
  }
  let ref = '',
    event = type
  if (type === 'operation') {
    const result = operation({
      db,
      u,
      a,
      day,
      next,
      cash,
      make,
      move,
      take,
      // Replay a reviewed request under the original operator, including their till.
      execute: (action, request) =>
        post(db, request?.role ? { id: request.user, role: request.role } : u, action, day, !!request),
    })
    ref = result.ref
    event = result.event
  } else if (['petty', 'pettyReview', 'pettyReverse', 'pettySettings'].includes(type)) {
    const action = pettyAction(db, a, u, day, next, cash)
    ref = action.ref
    event = action.event
  } else if (['period', 'journal', 'reviewJournal'].includes(type)) {
    const result = journalAction(db, a, user, day, next)
    ref = result.ref
    event = result.event
  } else if (['checkout', 'Sale', 'Quote', 'Purchase'].includes(type)) {
    const doc = make(type === 'checkout' ? 'Sale' : type, a)
    ref = doc.id
    event = type === 'checkout' ? 'Online order placed' : type + ' created'
  } else if (['stock', 'move', 'product'].includes(type)) {
    const p = a.id ? locate(db.products, a.id) : null
    if (type === 'product') {
      const barcode = (a.barcode ?? p?.barcode ?? '').trim().toUpperCase()
      if (barcode)
        check(
          /^[A-Z0-9-]{4,40}$/.test(barcode) &&
            !db.products.some((x) =>
              [x.id, x.code, ...(x === p ? [] : [x.barcode])].some((k) => k?.toUpperCase() === barcode),
            ) &&
            !db.ops.some((x) => x.kind === 'unit' && x.serial === barcode),
          'Choose a unique barcode.',
        )
      const data = {
        ...properties(db, p, a),
        ...(a.category ? { category: required(a.category) } : {}),
        barcode,
        price: number(a.price),
        cost: number(a.cost),
        min: number(a.min, 0, 9999),
        active: a.active === true,
      }
      if (!p) {
        ref = next('SKU')
        const x = {
          id: ref,
          shop: 0,
          depot: 0,
          brand: required(a.brand),
          name: required(a.name),
          category: required(a.category),
          size: required(a.size),
          details: {},
          code: '',
          option: [a.size, a.rating].filter(Boolean).join(' · '),
          rating: a.rating || unknown,
          construction: a.construction || 'Radial',
          picture: a.picture || '/spin/0.webp',
          ...data,
        }
        check(
          !db.products.some((old) => label(old).toLowerCase() === label(x).toLowerCase()),
          'This tyre is already listed.',
        )
        db.products.unshift(x)
        const qty = number(a.qty ?? 0, 0, 9999)
        if (qty) move(x, qty, 'Opening stock', ref)
        event = 'Tyre added'
      } else {
        if (p.verify) {
          const size = required(a.size)
          check(
            size !== unknown && ['Radial', 'Bias', 'Solid'].includes(a.construction) && a.confirmed === true,
            'Confirm size and construction before listing this tyre.',
          )
          const rating = a.rating?.trim() || unknown
          const spec = {
            size,
            rating,
            construction: a.construction,
            verify: false,
            option: [size, rating === unknown ? '' : rating].filter(Boolean).join(' · '),
          }
          check(
            !db.products.some(
              (x) => x.id !== p.id && label(x).toLowerCase() === label({ ...p, ...spec }).toLowerCase(),
            ),
            'This tyre is already listed.',
          )
          Object.assign(p, spec, data)
          const qty = number(a.qty ?? 0, 0, 9999)
          if (qty) move(p, qty, 'Opening stock', p.id)
        }
        Object.assign(p, data)
        ref = p.id
        event = 'Tyre updated'
      }
    } else {
      check(p && !p.verify, 'Confirm tyre details first.')
      const qty = number(a.qty, 1, 9999),
        why = required(a.note)
      const direction = type === 'move' || a.direction === 'Remove' ? -1 : 1
      const parts = move(p, direction * qty, why, type === 'move' ? 'Transfer' : 'Adjustment', a.place, {
        batchId: a.batchId,
        code: a.code,
        cost: a.cost ? number(a.cost) : p.cost,
      })
      if (direction > 0) {
        const lot = locate(db.batches,parts[0].batch)
        Object.assign(lot, batchInfo(db,lot,a,day,u))
      }
      if (direction > 0 && a.cost) p.cost = number(a.cost)
      if (type === 'move')
        move(p, qty, why, 'Transfer', a.place === 'depot' ? 'shop' : 'depot', { restore: parts })
      ref = p.id
      event = type === 'move' ? 'Transferred stock' : 'Adjusted stock'
    }
  } else if (['supplier', 'customer'].includes(type)) {
    const rows = type === 'customer' ? db.customers : db.suppliers
    if (a.id && staff(u)) locate(rows, a.id)
    const id = staff(u) ? a.id || next(type === 'supplier' ? 'SUP' : 'CUS') : user
    ref = upsert(rows, {
      id,
      name: required(a.name),
      phone: required(a.phone),
      email: a.email || '',
      address: a.address || '',
    })
    event = type === 'supplier' ? 'Supplier saved' : 'Customer saved'
  } else if (type === 'ask') {
    check(u.role === 'Customer', 'Sign in as a customer.')
    const p = locate(db.products, a.sku)
    check(visibleGroup(db, p) && sellable(p) && free(db, p, day, user) > 0, 'This tyre is unavailable.')
    const qty = number(a.qty, 1, Math.min(stock(p), 999))
    const wanted = number(a.wanted, 1, p.price - 1)
    const phone = required(a.phone)
    check(
      /^\+?[0-9 ()-]{7,19}$/.test(phone) && phone.replace(/\D/g, '').length >= 7,
      'Enter a valid phone number.',
    )
    check(['Chat', 'Call'].includes(a.channel), 'Select a contact method.')
    ref = next('REQ')
    db.deals.unshift({
      id: ref,
      sku: p.id,
      label: label(p),
      qty,
      wanted,
      list: p.price,
      channel: a.channel,
      phone,
      party: user,
      name: db.customers.find((x) => x.id === user)?.name || u.name || 'Customer',
      date: day,
      status: 'Requested',
      messages: [
        {
          date: day,
          side: 'Customer',
          body: a.body?.trim() || 'Can you offer a lower price?',
          amount: wanted,
        },
      ],
    })
    event = 'Price requested'
  } else if (['chat', 'offer', 'accept', 'decline', 'withdraw'].includes(type)) {
    const x = locate(db.deals, a.id)
    ref = x.id
    const desk = staff(u)
    check(desk || x.party === user, 'This request belongs to another customer.')
    check(
      ['Requested', 'Offered'].includes(x.status) || (type === 'withdraw' && x.status === 'Accepted'),
      'Request closed.',
    )
    const note = { date: day, side: desk ? 'Sales' : 'Customer' }
    if (type === 'chat') {
      note.body = required(a.body)
      event = 'Message sent'
    } else if (type === 'offer') {
      const p = locate(db.products, x.sku)
      check(sellable(p) && stock(p) >= x.qty, 'Check available stock before quoting.')
      x.price = number(a.price, 1, Math.min(p.price, x.list))
      check(
        /^\d{4}-\d{2}-\d{2}$/.test(a.expiry) &&
          Number.isFinite(Date.parse(a.expiry)) &&
          new Date(a.expiry).toISOString().startsWith(a.expiry) &&
          a.expiry >= day,
        'Choose a valid expiry date.',
      )
      x.expiry = a.expiry
      x.status = 'Offered'
      note.amount = x.price
      note.body = 'Offer valid through ' + x.expiry
      event = 'Price offered'
    } else if (type === 'accept') {
      check(
        !desk && x.status === 'Offered' && x.expiry >= day && x.price === a.price,
        'Review the latest valid offer.',
      )
      x.status = 'Accepted'
      note.body = 'Price accepted'
      event = note.body
    } else {
      x.status = type === 'decline' ? 'Declined' : 'Withdrawn'
      note.body = 'Request ' + x.status.toLowerCase()
      event = note.body
    }
    x.messages.push(note)
  } else if (type === 'plan' || type === 'payout') {
    const agent = locate(db.agents, a.agent).id,
      month = required(a.month)
    check(/^\d{4}-(0[1-9]|1[0-2])$/.test(month), 'Choose a valid month.')
    const performance = earnings(db, agent, month)
    if (type === 'plan') {
      check(!performance.paid, 'This plan already has payouts.')
      const rate = Number(a.rate)
      check(
        a.rate !== '' &&
          Number.isFinite(rate) &&
          rate >= 0 &&
          rate <= 100 &&
          Math.abs(rate * 100 - Math.round(rate * 100)) < 1e-8,
        'Use a rate from 0 to 100 with up to two decimals.',
      )
      ref = agent + '-' + month
      upsert(db.plans, {
        id: ref,
        agent,
        month,
        target: number(a.target),
        rate,
        bonus: number(a.bonus, 0),
        benefit: required(a.benefit),
      })
      event = 'Agent plan updated'
    } else {
      const payrollLink = db.ops.find((x) => x.kind === 'payLink' && x.agent === agent)
      check(
        !payrollLink ||
          !db.ops.some(
            (x) =>
              x.kind === 'attendance' &&
              x.employee === payrollLink.employee &&
              x.shift.startsWith(month) &&
              x.commission > 0,
          ),
        'Commission already recorded in payroll. Review duplicate compensation.',
      )
      const amount = performance.balance
      check(
        amount > 0 && amount === Number(a.amount) && month <= day.slice(0, 7),
        'Review the current payout balance.',
      )
      ref = next('PAY')
      db.payouts.unshift({ id: ref, date: day, agent, month, amount, plan: performance.plan, user })
      cash(-amount, 'Expense', ref, 'Cash', 'Agent incentive · ' + agent + ' · ' + month)
      event = 'Agent incentive paid'
    }
  } else if (type === 'agent') {
    const agent = a.id ? locate(db.agents, a.id) : { id: next('agent') }
    const zones = [
      ...new Set(
        required(a.areas)
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ]
    check(zones.length && zones.every((z) => z.toLowerCase() !== 'other'), 'Enter one or more named areas.')
    check(
      a.active || !assigned(db).some((x) => x.agent === agent.id && x.status !== 'Completed'),
      'Reassign open deliveries first.',
    )
    Object.assign(agent, {
      name: required(a.name),
      phone: required(a.phone),
      areas: zones,
      active: !!a.active,
    })
    if (!a.id) db.agents.push(agent)
    ref = agent.id
    event = 'Agent saved'
  } else if (type === 'cheque') {
    const c = locate(db.cheques, a.id),
      d = locate(db.docs, c.doc)
    check(held(c) && d.status !== 'Cancelled', 'Cheque closed.')
    if (a.status === 'Deposited')
      check(c.status === 'Pending' && day >= c.due, 'Deposit on or after the cheque date.')
    else if (a.status === 'Cleared') {
      check(c.status === 'Deposited' && c.amount <= openBalance(d), 'Deposit before clearing.')
      cash(c.amount, 'Sales', d.id, 'Cheque', c.id)
      d.paid += c.amount
      if (!openBalance(d)) d.settled = day
    } else if (a.status === 'Bounced' || a.status === 'Withdrawn') {
      check(a.status === (c.status === 'Pending' ? 'Withdrawn' : 'Bounced'), 'Invalid cheque transition.')
      c.reason = required(a.reason)
    } else throw Error('Choose a cheque action.')
    c.status = a.status
    c.updated = day
    ref = c.id
    event = 'Cheque ' + c.status.toLowerCase() + ' · ' + d.id
  } else if (type === 'entry') {
    check(a.method !== 'Petty cash', 'Use a petty cash voucher.')
    ref = required(a.note)
    const sign = a.direction === 'Income' ? 1 : -1
    cash(
      sign * number(a.amount),
      sign === 1 ? 'Other income' : 'Expense',
      ref,
      a.method,
      required(a.category),
    )
    event = sign === 1 ? 'Income recorded' : 'Expense recorded'
  } else if (type === 'rewardPlan') {
    db.rewardPlan = configurePlan(a)
    event = 'Loyalty benefits updated'
    ref = 'Rewards'
  } else if (type === 'credit') {
    ref = locate(db.customers, a.id).id
    upsert(db.credit, {
      id: ref,
      enabled: a.enabled === true,
      days: number(a.days, 1, 365),
      limit: number(a.limit, 0),
    })
    event = 'Credit terms updated'
  } else if (type === 'taxRule') {
    ref = configureTax(db, a, next)
    db.ops.unshift({
      id: next('TAXLOG'),
      kind: 'taxEdit',
      tax: ref,
      rule: { ...db.taxes.find((x) => x.id === ref) },
      date: day,
      user,
      status: 'Direct edit',
    })
    event = 'Tax settings updated'
  } else if (type === 'tenderSettings') {
    db.tenders = configureTenders(a)
    ref = 'Payment methods'
    event = 'Payment options updated'
  } else if (type === 'statementSettings') {
    db.statements = configureStatements(a)
    ref = 'Customer ledgers'
    event = 'Statement preferences updated'
  } else if (type === 'settings') {
    db.settings = {
      name: required(a.name),
      phone: required(a.phone),
      address: required(a.address),
      fee: number(a.fee, 0),
      valid: number(a.valid, 1, 365),
      capital: number(a.capital ?? db.settings.capital, 0, 1000000000000),
    }
    event = 'Settings updated'
  } else if (type === 'resolve') {
    const r = locate(db.returns, a.id)
    check(r.status === 'Pending', 'Request already processed.')
    ref = r.id
    if (a.approve) {
      const old = item(db, r.sku),
        swap = r.exchange && item(db, r.exchange)
      if (swap) {
        check(sellable(swap), 'Replacement no longer available.')
        take(swap, r.qty, 'Exchange issued', r.id, r)
      }
      const line = locate(locate(db.docs, r.doc).lines, r.sku)
      const restore = receiveUnits(db, r, a)
      r.status = 'Approved'
      r.returnCost = restore ? costOf(restore) : line.cost * r.qty
      if (a.restock) move(old, r.qty, 'Return restocked', r.id, 'shop', { restore, cost: line.cost })
      r.restock = !!a.restock
      if (!r.restock) r.inspection = { status: 'Quarantined', receivedBy: user, received: day }
      Object.assign(r, adjustment(db, r, swap, day))
      const orig = locate(db.docs, r.doc)
      check(!heldBy(db,'M20.06',t=>t.result.Invoice===orig.id),'Resolve the card dispute before issuing a refund.')
      if (openBalance(orig) > 0) {
        check(payable(db, orig) === openBalance(orig), 'Resolve pending cheques first.')
        r.credit = Math.min(openBalance(orig), Math.max(0, -r.delta))
        orig.returnCredit = (orig.returnCredit || 0) + r.credit
        orig.paid += r.credit
        if (orig.paid === orig.total) orig.settled = day
      }
      const settlement = r.delta + (r.credit || 0)
      if (settlement < 0) {
        check(
          u.role === 'Manager' || (r.requestedBy !== user && orig.user !== user),
          'Independent refund review required.',
        )
        let due = -settlement
        const before = db.returns.filter((x) => x.doc === orig.id && x.id !== r.id && x.status === 'Approved')
        if(orig.gift){
          r.giftRefund = giftRestoration(orig,before,due)
          due -= r.giftRefund
        }
        const sources = db.cash.filter((c) => c.ref === orig.id && c.category === 'Sales' && c.amount > 0)
        const methods = [...new Set(sources.map((c) => c.method))]
        for (const method of methods) {
          const cap =
            sum(
              sources.filter((c) => c.method === method),
              (c) => c.amount,
            ) +
            sum(
              db.cash.filter(
                (c) => before.some((x) => x.id === c.ref) && c.method === method && c.amount < 0,
              ),
              (c) => c.amount,
            )
          const n = Math.min(due, Math.max(0, cap))
          if (n) {
            cash(-n, swap ? 'Exchange' : 'Refund', r.id, method, r.doc)
            due -= n
          }
        }
        if (due) cash(-due, swap ? 'Exchange' : 'Refund', r.id, 'Cash', r.doc)
      } else cash(settlement, 'Exchange', r.id, a.method || 'Cash', r.doc)
      r.reviewedBy = user
      r.resolved = day
    } else r.status = 'Rejected'
    event = 'Return ' + r.status.toLowerCase()
  } else {
    const d = locate(db.docs, a.id)
    ref = d.id
    const sale = d.type === 'Sale',
      purchase = d.type === 'Purchase'
    if (!staff(u)) check(sale && d.party === user, 'This order belongs to another customer.')
    if (
      (type === 'fulfil' && d.status === 'Ready') ||
      (type === 'route' && ['Dispatch', 'Part', 'Deliver'].includes(a.step))
    )
      if (type === 'route' && d.dueDate && openBalance(d) > 0) {
        const t = terms(db, d.party, day)
        check(
          t.enabled && !t.overdue && t.used <= t.limit,
          'Credit hold. Collect payment or review credit terms before dispatch.',
        )
      }
    if (
      (type === 'fulfil' && d.status === 'Ready') ||
      (type === 'route' && ['Dispatch', 'Part', 'Deliver'].includes(a.step))
    )
      check(
        !d.lines.some((l) => l.parts?.some((p) => batchBlocked(db.batches.find((b) => b.id === p.batch)))),
        'Recall hold or quality hold on this invoice.',
      )
    if (type === 'assign' || type === 'route') {
      check(
        sale && d.delivery === 'Delivery' && ['Placed', 'Confirmed', 'Ready'].includes(d.status),
        'Choose an open delivery.',
      )
      if (type === 'assign') {
        check(d.route !== 'On road', 'Record a failed delivery before reassigning.')
        const rep = locate(db.agents, a.agent)
        check(rep.active, 'Agent inactive.')
        d.agent = rep.id
        d.area = required(a.area)
        check(d.area === 'Other' || rep.areas.includes(d.area), 'Choose an agent who covers this area.')
        d.route = 'Assigned'
      } else {
        check(
          d.agent && locate(db.agents, d.agent).active && (u.role !== 'Agent' || d.agent === user),
          'Not your delivery.',
        )
        if (['Dispatch', 'Deliver', 'Part'].includes(a.step)) {
          checkDispatch(db, d, day)
          checkPack(db, d, day)
        }
        if (d.plan?.capacity && a.step === 'Part')
          check(+a.qty <= d.plan.capacity, 'Split this load to fit the vehicle.')
        if (d.plan?.capacity && a.step === 'Deliver')
          check(
            d.lines.reduce((n, l) => n + remaining(d, l), 0) <= d.plan.capacity,
            'Use a partial trip before final delivery.',
          )
        if (a.step === 'Accept' && d.status === 'Placed') d.status = 'Confirmed'
        else if (a.step === 'Prepare' && d.status === 'Confirmed') d.status = 'Ready'
        else if (a.step === 'Dispatch' && d.status === 'Ready' && ['Assigned', 'Failed'].includes(d.route))
          d.route = 'On road'
        else if (d.route === 'On road' && a.step === 'Fail') {
          d.route = 'Failed'
          d.failure = required(a.note)
          refreshCode(d)
        } else if (d.route === 'On road' && a.step === 'Part') {
          const l = locate(d.lines, a.sku)
          check(
            !awaitingTransfer(d) && Number(a.qty) < d.lines.reduce((n, x) => n + remaining(d, x), 0),
            'Use final delivery for the last units or verify payment.',
          )
          const delivered = d.method === 'Pay on delivery' ? onHandover(d, l, Number(a.qty), day) : null
          trip(d, l, a.qty, u, day, a, 0, 0)
          if (delivered) d.trips.at(-1).posting = delivered
          refreshCode(d)
          d.route = 'Assigned'
        } else if (d.route === 'On road' && a.step === 'Deliver') {
          if (a.offline) {
            const problem = conflict(db, u, a)
            check(u.role === 'Agent' && a.requestId && !problem, problem || 'Invalid delivery receipt.')
            d.offlineReceipt = a.requestId
          }
          const due = collectAtDoor(d)
          check(!awaitingTransfer(d), 'The accounts desk must verify the transfer first.')
          check(payable(db, d) === openBalance(d), 'Resolve the cheque first.')
          check(number(a.collected, 0, d.total) === due, 'Collect the exact outstanding balance.')
          d.lines
            .filter((l) => remaining(d, l))
            .forEach((l, i) => trip(d, l, remaining(d, l), u, day, a, i ? 0 : d.fee, i ? 0 : due))
          d.proof = required(a.note)
          if (due) {
            cash(due, 'Sales', d.id, 'Cash', 'Collected on delivery · ' + d.agent)
            d.paid += due
            d.originalMethod ??= d.method
            d.method = 'Cash'
          }
          d.status = 'Completed'
          d.completed = day
          d.route = 'Delivered'
          delete d.code
        } else throw Error('Delivery stage already changed.')
      }
      event = (type === 'assign' ? 'Assigned' : a.step) + ' · ' + d.agent
      d.trail ??= []
      d.trail.push({ day, event, by: user, note: a.note || '' })
    } else if (type === 'convert') {
      check(
        d.type === 'Quote' && d.status === 'Open' && d.expiry >= day,
        'Only valid open quotations can be converted.',
      )
      check(!d.version || d.signoff, 'The customer must accept this revision first.')
      const inv = make('Sale', {
        ...d,
        source: d.id,
        method: a.method,
        bank: a.bank,
        chequeNo: a.chequeNo,
        due: a.due,
      })
      d.status = 'Converted'
      d.invoice = inv.id
      ref = inv.id
      event = 'Quotation invoiced'
    } else if (type === 'pickupCredit') {
      check(canConvertPickup(db, d), 'Choose an unpaid cash pickup that is ready for collection.')
      check(payable(db, d) === openBalance(d), 'Resolve the cheque first.')
      const balance = openBalance(d)
      check(Number(a.balance) === balance, 'Balance changed. Review the pickup again.')
      d.dueDate = creditDue(db, d.party, balance, day)
      d.pickupApproval = { user, day, balance, reason: required(a.reason), dueDate: d.dueDate }
      event = 'Pickup balance approved for credit'
    } else if (type === 'fulfil') {
      check(sale && stages.includes(d.status) && d.status !== 'Completed', 'Order cannot advance.')
      check(
        d.delivery !== 'Delivery' || d.status !== 'Ready',
        'Use Area deliveries for dispatch and handover.',
      )
      const blocked = pickupBlock(db, d, day)
      check(!blocked, blocked)
      d.status = stages[stages.indexOf(d.status) + 1]
      if (d.status === 'Completed') d.completed = day
      event = 'Order ' + d.status.toLowerCase()
    } else if (['cancelOrder', 'void', 'cancelPO'].includes(type)) {
      if (sale) {
        check(
          !d.trips?.length &&
            type !== 'cancelPO' &&
            d.route !== 'On road' &&
            (d.status === 'Placed' || (staff(u) && ['Confirmed', 'Ready'].includes(d.status))),
          'Only outstanding orders can be cancelled.',
        )
        for (const l of d.lines) {
          cancelUnits(db, d.id, l.id)
          for (const [place, qty] of Object.entries(l.issued || { shop: l.qty })) {
            if (qty)
              move(item(db, l.id), qty, 'Order cancelled', d.id, place, {
                restore: l.parts?.filter((t) => t.place === place),
                cost: l.cost,
              })
          }
        }
        for (const c of db.cheques.filter((c) => c.doc === d.id && held(c))) {
          check(c.status === 'Pending', 'Resolve the deposited cheque before cancelling.')
          c.status = 'Withdrawn'
          c.reason = 'Order cancelled'
          c.updated = day
        }
        // Reverse actual receipts individually. A pending cheque never moved cash.
        let remaining = d.paid
        const receipts = db.cash.filter((c) => c.ref === d.id && c.category === 'Sales' && c.amount > 0)
        for (const c of receipts.reverse()) {
          const amount = Math.min(remaining, c.amount)
          cash(-amount, 'Cancellation', d.id, c.method, c.id)
          remaining -= amount
        }
        // Earlier demo databases may retain a paid total without individual receipts.
        if (remaining) cash(-remaining, 'Cancellation', d.id, 'Earlier payment')
        d.paid = 0
      } else
        check(
          (purchase && type === 'cancelPO' && ['Draft', 'Ordered'].includes(d.status)) ||
            (d.type === 'Quote' && type === 'void' && d.status === 'Open'),
          'Cannot cancel this document.',
        )
      d.status = 'Cancelled'
      d.cancelledOn = day
      event = d.type + ' cancelled'
    } else if (type === 'order') {
      check(purchase && d.status === 'Draft', 'Purchase already submitted.')
      checkPurchaseTerms(db, d, day, true)
      d.orderedOn = day
      d.status = 'Ordered'
      event = 'Purchase ordered'
    } else if (type === 'receive') {
      check(!db.ops.some(r=>r.kind==='tradeDiscrepancy'&&r.purchase===d.id&&r.hold&&r.status!=='Cleared'),'Trade document discrepancy must be independently cleared before receiving.')
      check(purchase && ['Ordered', 'Partial'].includes(d.status), 'Select an outstanding purchase order.')
      let count = 0
      const receipt = { id: next('GRN'), date: day, units: 0, value: 0 }
      for (const l of d.lines) {
        const qty = number(a.receipt[l.id] ?? 0, 0, l.qty - l.received)
        if (!qty) continue
        l.received += qty
        count += qty
        receipt.units += qty
        receipt.value += qty * l.price
        const p = item(db, l.id)
        p.cost = l.price
        const [part] = move(p, qty, 'Goods received', ref, a.place || 'depot', { code: a.code })
        const lot = locate(db.batches,part.batch)
        Object.assign(lot,batchInfo(db,lot,{...a,supplier:d.party},day,u))
      }
      check(count, 'Enter at least one received unit.')
      ;(d.receipts ??= []).push(receipt)
      d.status = d.lines.every((l) => l.qty === l.received) ? 'Received' : 'Partial'
      if (d.status === 'Received') d.receivedOn = day
      event = 'Goods received'
    } else if (['paySale', 'payPO'].includes(type)) {
      check(
        (sale && type === 'paySale') || (purchase && purchasePayable(d) && type === 'payPO'),
        'Payment unavailable.',
      )
      if (isTransferOrder(d)) {
        check(canVerifyTransfer(u), 'Accounts or Manager must verify the transfer.')
        check(a.method === 'Bank transfer', 'Match the bank transfer before recording a receipt.')
      } else
        check(
          sale ? db.tenders.receipts.includes(a.method) : methods.includes(a.method),
          'Select a valid payment method.',
        )
      if (purchase)
        check(
          !db.ops.some((x) => x.kind === 'supplierBill' && x.po === d.id && x.variance),
          'Resolve supplier bill disputes before payment.',
        )
      const amt = number(a.amount, 1, payable(db, d))
      let paymentRequest
      if (purchase && strictPurchase(d)) {
        paymentRequest = db.ops.find(x => x.kind === 'supplierPayment' && x.id === a.paymentRequest)
        check(paymentRequest?.document === d.id && paymentRequest.status === 'Approved' && paymentRequest.user === user && paymentRequest.reviewer !== user && paymentRequest.amount === amt && paymentRequest.method === a.method, 'An independently approved payment request is required.')
        if (a.method === 'Bank transfer') approvedBeneficiary(db,d.party,paymentRequest.beneficiary)
        if (paymentRequest.batch) {
          const batch = db.ops.find(r=>r.kind==='supplierBatch'&&r.id===paymentRequest.batch)
          check(batch?.status==='Approved'&&batch.id===a.batch&&batch.user===user&&batch.lines.some(l=>l.request===paymentRequest.id&&['Ready','Confirmed'].includes(l.status)), 'Release through reviewed payment batch.')
          const line=batch.lines.find(l=>l.request===paymentRequest.id)
          line.status='Posted'
          line.attempts.push({day,user,result:'Posted',evidence:required(a.evidence)})
          if(batch.lines.every(l=>['Posted','Cancelled'].includes(l.status)))batch.status='Completed'
        }
        paymentRequest.evidence = required(a.evidence)
        paymentRequest.status = 'Posted'
        paymentRequest.posted = day
      }
      d.originalMethod ??= d.method
      d.method = a.method
      if (a.method === 'Cheque') {
        addCheque(d, amt, a)
        event = 'Cheque received'
      } else {
        d.paid += amt
        if (d.pendingCollection) d.pendingCollection = openBalance(d)
        if (!openBalance(d)) d.settled = day
        cash(purchase ? -amt : amt, purchase ? 'Procurement' : 'Sales', ref, a.method, paymentRequest ? paymentRequest.reference + ' · ' + paymentRequest.evidence : undefined)
        event = isTransferOrder(d) ? 'Bank transfer verified' : 'Payment recorded'
      }
    } else if (type === 'request' || type === 'return') {
      check(
        sale && d.status === 'Completed' && (d.paid === d.total || (type === 'return' && !a.exchange)),
        'Complete the sale and its payment before returning items.',
      )
      const l = locate(d.lines, a.sku)
      const qty = number(a.qty, 1, unitsLeft(db, d, l))
      if (a.exchange)
        check(a.sku !== a.exchange && sellable(item(db, a.exchange)), 'Choose a different replacement tyre.')
      ref = next('RET')
      db.returns.unshift({
        id: ref,
        doc: d.id,
        party: d.party,
        name: d.name,
        date: day,
        sku: l.id,
        label: l.label,
        qty,
        price: l.price,
        exchange: a.exchange || '',
        reason: required(a.reason),
        requestedBy: user,
        status: 'Pending',
      })
      event = 'Return requested'
    } else throw Error('Unknown action.')
    if (sale) track(d, day)
  }
  validateUnits(db)
  syncRewards(db, day)
  // A new recall may cover already reserved stock. Preserve the promise but never
  // let subsequent operations increase the shortfall.
  const recalling =
    type === 'operation' && (a.op === 'Recall batch' || (a.op === 'Review batch' && a.action === 'Hold'))
  syncCRM(db, day, recalling ? recallDeficits(db, day) : shortage)
  db.history.unshift({ id: next('LOG'), event, ref, date: day, user })
  return ref
}
export function transact(db, user, action, day = dateKey()) {
  checkOperator(db, user, action, day)
  const { requestId, expectedRevision, ...body } = action
  if (requestId) {
    const old = db.requests?.find((x) => x.id === requestId && x.user === user.id)
    if (old) {
      check(old.body === JSON.stringify(body), 'Conflicting request identifier.')
      return { db, ref: old.ref }
    }
  }
  check(expectedRevision == null || expectedRevision === db.revision, 'Stale revision. Reload and try again.')
  let next = structuredClone(db)
  let ref = post(next, user, action, day)
  const isSale =
    ['Sale', 'checkout', 'convert'].includes(action.type) ||
    (action.type === 'operation' &&
      (action.op === 'POS sale' ||
        (action.op === 'Decide change' &&
          next.docs.some((d) => d.id === ref && !db.docs.some((b) => b.id === ref)))))
  if (isSale && policies(next).margin) {
    const margin = marginSnapshot(next, locate(next.docs, ref))
    if (belowFloor(margin)) {
      // Discard all simulated mutations. Review never holds stock, funds or points.
      next = structuredClone(db)
      upgrade(next)
      ref = submitApproval(next, user, body, day, 'Margin', margin)
    }
  }
  if (requestId)
    next.requests = [
      { id: requestId, user: user.id, body: JSON.stringify(body), ref },
      ...(db.requests || []),
    ].slice(0, 50)
  if (!next.branchId) refreshHolds(next)
  enqueue(next, action, ref, day)
  trace(db, next, user, day, action, ref)
  next.revision++
  return { db: next, ref }
}

export function seed() {
  const companies = [
    'Nimal Perera',
    'Kandy Earthworks',
    'Southern Haulage',
    'Rajarata Farms',
    'Kelani Freight',
    'City Plant Hire',
  ]
  const contacts = (names, prefix) =>
    names.map((name, i) => ({
      id: !prefix && !i ? 'customer' : (prefix || 'CUS') + '-' + (101 + i),
      name,
      phone: '077 000 00' + (10 + i),
      email: 'desk' + i + '@example.com',
      address: ['Colombo', 'Kandy', 'Galle', 'Anuradhapura', 'Kelaniya', 'Negombo'][i],
    }))
  const db = {
    credit: ['customer', 'CUS-103'].map((id) => ({ id, limit: 500000, days: 30, enabled: true })),
    revision: 0,
    sequence: 1000,
    docs: [],
    returns: [],
    cash: [],
    history: [],
    moves: [],
    customers: contacts(companies, ''),
    suppliers: contacts(
      ['Lanka Rubber Supply', 'Eastern Tyre Imports', 'Island Agri Parts', 'Summit Industrial'],
      'SUP',
    ),
    settings: {
      name: 'Heavy Machinery Tyre Point',
      address: '445, Furgason Road, Mattakkuliya, Colombo 15',
      phone: '+94 112 525 283',
      fee: 2500,
      valid: 14,
    },
    products: inventory.map((p, i) => {
      const price =
        ([138000, 112000, 165000, 84500, 12500, 98000, 144000, 178000, 47000, 69000, 225000, 31000][
          machines.indexOf(p.category)
        ] || 65000) +
        ((i * 13) % 19) * 750
      const verify = p.construction === unknown,
        limited = i > 25 && i % 7 === 0
      return {
        ...p,
        price: verify ? 0 : price,
        cost: verify ? 0 : Math.round((price * 0.71) / 100) * 100,
        active: true,
        verify,
        min: 4,
        shop: verify ? 0 : limited ? i % 5 : 5 + (i % 8),
        depot: verify || limited ? 0 : 7 + (i % 11),
      }
    }),
  }
  const admin = { ...profile.admin, id: 'admin' }
  const head = (a, offset = 0) => post(db, admin, a, dateKey(offset))
  const lines = (i, qty) => [{ id: db.products[i].id, qty }]
  for (let i = 0; i < 30; i++) {
    const t = i - 29
    const party = db.customers[i % 6].id
    if (i % 5 !== 3)
      head(
        {
          type: 'Sale',
          party,
          lines: lines(((i * 5 + 4) % 25) + Math.floor(i / 5), 1 + (i % 3)),
          agent: db.agents?.[i % 3]?.id,
          method: i === 26 ? 'On account' : methods[i % 2],
        },
        t,
      )
    if (i % 2 === 0 || !t)
      head(
        {
          type: 'entry',
          direction: 'Expense',
          category: i % 4 ? 'Transport' : 'Operations',
          note: i % 4 ? 'Delivery fuel' : 'Workshop supplies',
          method: 'Cash',
          amount: 7800 + ((i * 3100) % 42000),
        },
        t,
      )
  }
  let po = head({ type: 'Purchase', party: db.suppliers[0].id, lines: lines(5, 6) }, -6)
  // The opening supplier balance predates independent invoice approval.
  const historical = db.docs.find(d => d.id === po)
  delete historical.matching
  delete historical.matchedTotal
  head({ type: 'order', id: po }, -5)
  head({ type: 'receive', id: po, receipt: { [db.products[5].id]: 6 } }, -4)
  head({ type: 'payPO', id: po, amount: 115000, method: 'Bank transfer' }, -4)
  const old = db.docs.find((d) => d.type === 'Sale' && d.party === 'customer')
  head({ type: 'return', id: old.id, sku: old.lines[0].id, qty: 1, reason: 'Incorrect size ordered' }, -2)
  head({ type: 'Quote', party: db.customers[1].id, lines: lines(8, 4), expiry: dateKey(12) }, -2)
  po = head({ type: 'Purchase', party: db.suppliers[2].id, lines: lines(28, 8) }, -1)
  head({ type: 'order', id: po }, -1)
  head({ type: 'Quote', party: db.customers[3].id, lines: lines(17, 2), expiry: dateKey(14) })
  const p = db.products[3]
  post(
    db,
    { id: 'customer', role: 'Customer' },
    {
      type: 'checkout',
      ...db.customers[0],
      lines: [{ id: p.id, price: p.price, qty: 2 }],
      delivery: 'Pickup',
      method: 'Pay on pickup',
    },
    dateKey(),
  )
  post(
    db,
    { id: 'customer', role: 'Customer' },
    {
      ...db.customers[0],
      type: 'checkout',
      delivery: 'Delivery',
      area: 'Colombo',
      method: 'Pay on delivery',
      lines: [{ id: db.products[10].id, qty: 1, price: db.products[10].price }],
    },
    dateKey(),
  )
  return db
}
export function summary(db, from = '', to = '9999') {
  const within = (r) => r.date >= from && r.date <= to
  const cash = db.cash.filter(within)
  const sales = db.docs.filter((d) => d.type === 'Sale' && d.status !== 'Cancelled' && within(d))
  const receipts = sum(
    cash.filter((c) => c.amount > 0),
    (c) => c.amount,
  )
  const spending = -sum(
    cash.filter((c) => c.amount < 0),
    (c) => c.amount,
  )
  return {
    cash,
    sales,
    receipts,
    spending,
    net: receipts - spending,
    booked: sum(sales, (d) => d.total),
    due: sum(sales, openBalance),
    units: sum(db.products, stock),
    value: batchValue(db),
  }
}

export function stockState(p, db) {
  const n = db?.products ? Math.max(0, free(db, p, dateKey())) : stock(p)
  return p.verify
    ? 'Enquiry only'
    : !p.active
      ? 'Inactive'
      : !n
        ? 'Out of stock'
        : n <= p.min
          ? 'Low stock'
          : 'In stock'
}

import { freight, checkPack } from './review/fleet.js'
