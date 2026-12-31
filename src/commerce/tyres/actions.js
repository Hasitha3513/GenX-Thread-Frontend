import { locateManagedLot } from '../advanced/warehouse.js'
import { approvedBin } from '../../domain/rules/warehouseBins.js'
import { choice, ensure, get, required, records, supply } from '../suite/core.js'
import { dotDate } from '../suite/stock.js'
import {
  featureChoices,
  groupOf,
  groupsOf,
  lineage,
  visibleGroup,
  defaultCategories,
} from '../../tyreProfile.js'
const clean = (v, n = 80) => {
  const s = String(v ?? '').trim()
  ensure(s.length <= n, 'Keep text within ' + n + ' characters.')
  return s
}
export function properties(db, p, a) {
  const values = {}
  if (a.tyreGroup !== undefined || !p) {
    const id = a.tyreGroup === undefined ? groupOf(a) : required(a.tyreGroup)
    get(groupsOf(db), id)
    ensure(p?.tyreGroup === id || visibleGroup(db, { tyreGroup: id }), 'Choose a visible category.')
    values.tyreGroup = id
  }
  for (const [k, opts] of Object.entries(featureChoices))
    if (a[k] !== undefined) values[k] = a[k] ? choice(a[k], [...opts, p?.[k]].filter(Boolean)) : ''
  if (a.depth !== undefined) {
    const x = clean(a.depth)
    ensure(
      !x || (/^\d{1,3}(\.\d{1,2})?$/.test(x) && +x > 0 && +x <= 200),
      'Check tread depth in millimetres.',
    )
    values.depth = x
  }
  if (a.loadIndex !== undefined) {
    values.loadIndex = clean(a.loadIndex, 7)
    ensure(
      !values.loadIndex || /^\d{1,3}(\/\d{1,3})?$/.test(values.loadIndex),
      'Enter a load index such as 112 or 156/150.',
    )
  }
  if (a.speedSymbol !== undefined) {
    values.speedSymbol = clean(a.speedSymbol, 4).toUpperCase()
    ensure(
      !values.speedSymbol || /^(?:[A-Z][0-9]?|ZR|\(Y\))$/.test(values.speedSymbol),
      'Check the speed symbol.',
    )
  }
  if (a.features !== undefined) values.features = clean(a.features, 260)
  if (a.specSource !== undefined) values.specSource = clean(a.specSource, 150)
  const season = values.season ?? p?.season
  if (season) {
    const source = values.specSource ?? (season === p?.season ? p.specSource : '')
    ensure(source, 'Enter a source for the seasonal classification.')
  }
  return values
}
export function batchInfo(db, b, a, day, u) {
  const data = {}
  if (a.dot !== undefined) {
    const dot = clean(a.dot, 4)
    if (dot) ensure(dotDate(dot) <= (b?.date || day), 'Manufacture week cannot follow receipt.')
    if (b)
      ensure(
        !records(db, 'unit').some((x) => x.batch === b.id && x.dot && dot && x.dot !== dot),
        'Serial manufacture weeks differ. Leave this field blank for mixed lots.',
      )
    data.dot = dot
  }
  if (a.bin !== undefined) {
    const code = clean(a.bin,48).toUpperCase()
    if (code !== (b.bin || '')) {
      if (!code) {
        ensure(b.binPurpose !== 'Quarantine' && !approvedBin(db,b.bin), 'Relocate to an approved bin rather than clearing a managed assignment.')
        data.bin = ''
      } else {
        const located = locateManagedLot(db,{...b},code,u,'')
        data.bin = located.bin
        data.binPurpose = located.binPurpose
      }
    }
  }
  if (a.supplier !== undefined) data.supplier = a.supplier ? get(db.suppliers, a.supplier).id : ''
  if (a.origin !== undefined) data.origin = clean(a.origin, 60)
  return data
}
export const tyreActions = {
  'Save tyre category': [
    [],
    ({ db, a, add, next }) => {
      const old = a.id ? get(db.tyreCategories, a.id) : null
      const name = required(clean(a.name)),
        parent = a.parent || '',
        id = old?.id || next('CAT')
      if (parent) get(db.tyreCategories, parent)
      ensure(
        !db.tyreCategories.some(
          (x) => x.id !== id && x.parent === parent && x.name.toLowerCase() === name.toLowerCase(),
        ),
        'A category with this name already exists here.',
      )
      const row = { id, name, parent, visible: choice(a.visible, ['Show', 'Hide']) === 'Show' }
      const before = old ? { ...old } : null
      if (old) Object.assign(old, row)
      else db.tyreCategories.push(row)
      ensure(
        db.tyreCategories.every((x) => {
          const d = lineage(db, x.id).length
          return d > 0 && d <= 5
        }),
        'Avoid loops and keep up to five category levels.',
      )
      add('categoryChange', { target: id, before, after: { ...row } }, 'CHG')
      return row
    },
  ],
  'Remove tyre category': [
    [],
    ({ db, a, add }) => {
      const r = get(db.tyreCategories, a.id)
      ensure(!defaultCategories().some((x) => x.id === r.id), 'Built-in categories can be hidden.')
      ensure(
        !db.tyreCategories.some((x) => x.parent === r.id) && !db.products.some((p) => groupOf(p) === r.id),
        'Move all products and subcategories before removing this category.',
      )
      db.tyreCategories = db.tyreCategories.filter((x) => x !== r)
      return add('categoryChange', { target: r.id, before: r, after: null }, 'CHG')
    },
  ],
  'Assign tyre category': [
    supply,
    ({ db, a, add }) => {
      const id = get(db.tyreCategories, a.tyreGroup).id
      ensure(visibleGroup(db, { tyreGroup: id }), 'Choose a visible category.')
      ensure(
        Array.isArray(a.skus) && a.skus.length > 0 && new Set(a.skus).size === a.skus.length,
        'Select one or more tyres.',
      )
      const changes = a.skus.map((sku) => {
        const p = get(db.products, sku),
          before = groupOf(p)
        p.tyreGroup = id
        return { sku, before }
      })
      return add('categoryAssignment', { changes, target: id }, 'MOVE')
    },
  ],
  'Update batch details': [
    supply,
    ({ db, day, a, add, u }) => {
      const b = get(db.batches, a.id)
      const before = { dot: b.dot, bin: b.bin, supplier: b.supplier, origin: b.origin }
      const data = batchInfo(db, b, a, day, u)
      ensure(
        !b.supplier ||
          !db.docs.some((d) => d.id === b.ref && d.type === 'Purchase') ||
          data.supplier === undefined ||
          data.supplier === b.supplier,
        'The purchase order fixes the supplier.',
      )
      Object.assign(b, data)
      return add(
        'batchReview',
        { batch: b.id, action: 'Details', before, after: data, note: required(clean(a.note, 240)) },
        'QC',
      )
    },
  ],
  'Review batch': [
    supply,
    ({ db, day, a, u, add }) => {
      const b = get(db.batches, a.id),
        action = choice(a.action, ['Hold', 'Release'])
      ensure(
        action === 'Hold' ? !b.qualityHold && b.shop + b.depot > 0 : b.qualityHold,
        'Batch status changed.',
      )
      ensure(action === 'Hold' || u.role === 'Manager', 'Manager release required.')
      ensure(action==='Hold'||!db.ops.some(x=>x.kind==='qualityCase'&&x.batch===b.id&&!['Closed','Passed'].includes(x.status)),'Open quality case requires an independent passed retest or sample review.')
      const r = add('batchReview', { batch: b.id, action, note: required(clean(a.note, 240)) }, 'QC')
      if (action === 'Hold') b.qualityHold = r.id
      else delete b.qualityHold
      return r
    },
  ],
}
