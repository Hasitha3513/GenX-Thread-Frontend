import test from 'node:test'
import assert from 'node:assert/strict'
import { readMarks, validWeek, narrow, vehicleRows, roadOptions } from '../src/commerce/care/matching.js'
test('Sidewall reader separates sizes, DOT and unrelated numbers', () => {
  assert.deepEqual(readMarks('205 / 55 R 16 DOT H5 1225'), { size: '205/55R16', dot: '1225' })
  assert.deepEqual(readMarks('12.00R20 2025'), { size: '12.00R20', dot: '' })
  assert.equal(readMarks('23.5 x 25').size, '23.5X25')
  for (const v of ['5424', '0024', '1240']) assert.equal(validWeek(v, '2026-02-10'), false)
})
test('Verified matches exclude stale sizes and inactive listings and honour year range', () => {
  const r = { kind: 'fitment', active: true, year: 2019, through: 2022, sku: 'a', size: 'X', make: 'A' }
  const db = {
    ops: [r, { ...r, size: 'Y' }, { ...r, active: false }],
    products: [{ id: 'a', size: 'X', active: true }],
  }
  assert.deepEqual(narrow(vehicleRows(db), { make: 'A', year: 2022 }), [r])
  assert.deepEqual(narrow(vehicleRows(db), { year: 2023 }), [])
  db.products[0].active = false
  assert.deepEqual(vehicleRows(db), [])
})
test('Application suggestions never override a supplied terrain', () => {
  const p = { category: 'Cars', active: true, size: '20' }
  const rows = roadOptions([p, { ...p, terrain: 'City' }, { ...p, terrain: 'Field' }], 'City')
  assert.deepEqual(rows.suggestions, [p])
  assert.equal(rows.exact.length, 1)
})
