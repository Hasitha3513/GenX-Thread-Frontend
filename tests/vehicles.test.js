import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { vehicleGroups, vehicleTypes, enquiryTypes, branchStoreLink } from '../src/vehicleGroups.js'
import {
  machines,
  filterMatches,
  catalogue,
  references,
  inventory,
  groupPatterns,
  quoteText,
  itemLabel,
  product,
  finderOptions,
  byVehicle,
  variantList,
  catalogueBrands,
  unknown,
} from '../src/catalogue.js'
import { enquiryText } from '../src/enquiry.js'

test('Five vehicle tabs preserve the 12 machinery filters and use a complete 4 × 5 WebP sheet', () => {
  assert.deepEqual(
    vehicleGroups.map((g) => g.id),
    ['heavy', 'light', 'two', 'three', 'other'],
  )
  assert.deepEqual(
    vehicleGroups.map((g) => g.items.length),
    [12, 5, 5, 5, 5],
  )
  assert.equal(new Set(vehicleTypes).size, 32)
  const sheet = readFileSync('public/vehicles.webp')
  assert.equal(sheet.toString('ascii', 8, 12), 'WEBP')
  assert.equal(sheet.readUInt16LE(26) & 0x3fff, 1536)
  assert.equal(sheet.readUInt16LE(28) & 0x3fff, 1024)
  for (const name of machines) {
    assert.ok(filterMatches({ category: name }).length)
  }
})
test('All 32 vehicle types have reachable tyres and the 20 new types retain their enquiry context', () => {
  assert.equal(groupPatterns(references).length, 42)
  assert.equal(references.length, 119)
  assert.equal(catalogue.length, inventory.length + references.length)
  assert.equal(new Set(catalogue.map((p) => p.id)).size, catalogue.length)
  assert.equal(new Set(catalogue.map(itemLabel)).size, catalogue.length)
  assert.equal(catalogueBrands.length, 19)
  for (const category of vehicleTypes) {
    const results = filterMatches({ category })
    assert.ok(results.length > 0, category)
    if (machines.includes(category)) continue
    assert.ok(groupPatterns(results).length >= 2, category)
    assert.ok(enquiryTypes.includes(category))
    assert.ok(enquiryText({ type: category, mark: 'Sample' }).includes('Vehicle: ' + category + '\n'))
    for (const p of results) {
      assert.ok(p.reference && p.size !== unknown && p.brand && p.name)
      assert.ok(finderOptions({ category, brand: p.brand }).sizes.includes(p.size))
      assert.ok(finderOptions({ category, size: p.size }).brands.includes(p.brand))
      assert.ok(filterMatches({ category, size: p.size, brand: p.brand }).includes(p))
      assert.ok(variantList(p).includes(p))
      assert.equal(product(p.id), p)
      assert.equal(new URL(p.source).protocol, 'https:')
      assert.equal(readFileSync('public' + p.picture).toString('ascii', 8, 12), 'WEBP')
      assert.ok(!('price' in p || 'shop' in p || 'depot' in p))
      const line = quoteText([{ id: p.id, qty: 1 }])
      for (const val of [p.brand, p.name, p.size, p.category, p.details['Wheel position']].filter(Boolean))
        assert.ok(line.includes(val), line)
    }
  }
})
test('Switching vehicle type keeps compatible filters, clears stale filters and preserves special markings', () => {
  assert.deepEqual(byVehicle({ category: 'Cars', size: '185/65R15', brand: 'Apollo' }, 'Tuk Tuks'), {
    category: 'Tuk Tuks',
  })
  assert.deepEqual(byVehicle({ category: 'SUVs & 4×4s', size: '265/65R17', brand: 'Yokohama' }, 'Pickups'), {
    category: 'Pickups',
    size: '265/65R17',
    brand: 'Yokohama',
  })
  assert.ok(filterMatches({ q: '195/70R15C' }).some((p) => p.category === 'Vans' && p.rim === '15'))
  assert.ok(filterMatches({ q: '58-622' }).some((p) => p.category === 'Bicycles' && !p.rim))
  assert.ok(filterMatches({ q: '4.00-8', category: 'Tuk Tuks' }).length >= 2)
  assert.ok(
    filterMatches({ q: '70/100-17', category: 'Dirt Bikes' }).some(
      (p) => p.details['Wheel position'] === 'Front',
    ),
  )
})
test('Only listings published at the selected branch open filtered store results', () => {
  const name = 'SUVs & 4×4s'
  const root = {
    products: [{ category: name, active: false }],
    branches: [{ branchId: 'BR1', products: [{ category: name, active: true }] }],
  }
  for (const branch of ['HQ', 'BR2']) assert.equal(branchStoreLink(name, root, branch), '')
  const link = new URL(branchStoreLink(name, root, 'BR1'), 'https://example.org')
  assert.equal(link.pathname, '/store/')
  assert.equal(link.searchParams.get('category'), name)
  assert.equal(branchStoreLink('Vans', root, 'BR1'), '')
})
