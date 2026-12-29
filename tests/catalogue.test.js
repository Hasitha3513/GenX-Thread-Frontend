import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, statSync } from 'node:fs'
import {
  inventory,
  groupPatterns,
  product,
  brands,
  machines,
  sizes,
  filterMatches,
  variantList,
  quoteText,
  specifications,
  itemLabel,
  unknown,
  storeNumber,
} from '../src/catalogue.js'
const groups = groupPatterns(inventory)
test('all HMTP listings link to a source and a product photo', () => {
  assert.equal(groups.length, 37)
  assert.equal(new Set(groups.map(([t]) => t.picture)).size, 37)
  assert.deepEqual(
    brands.map((brand) => groupPatterns(filterMatches({ brand })).length),
    [7, 6, 14, 4, 6],
  )
  for (const [p] of groups) {
    assert.equal(new URL(p.source).hostname, 'hmtp.lk')
    assert.ok(statSync('public' + p.picture).size > 10000)
    assert.ok(variantList(p).length)
  }
})
test('every item has a unique link and an unambiguous quote selection', () => {
  assert.equal(inventory.length, 126)
  assert.equal(new Set(inventory.map((t) => t.id)).size, inventory.length)
  assert.equal(new Set(inventory.map(itemLabel)).size, inventory.length)
  for (const t of inventory) {
    assert.equal(product(t.id), t)
    assert.match(t.id, /^[a-zA-Z0-9-]+$/)
    assert.equal(specifications(t)['Tyre size'], t.size)
    assert.ok(machines.includes(t.category) && brands.includes(t.brand))
  }
})
test('the finder and text search reach all listed sizes and machine categories', () => {
  for (const category of machines) assert.ok(filterMatches({ category }).length > 0)
  for (const { size, brand, category, id } of inventory) {
    assert.ok(filterMatches({ size, category, brand }).some((t) => t.id === id))
    assert.ok(filterMatches({ q: size }).some((t) => t.id === id))
    if (size !== unknown) assert.ok(sizes(filterMatches({ brand, category })).includes(size))
  }
  assert.deepEqual(filterMatches({ q: '!' }), [])
  assert.equal(filterMatches({ q: 'Aeolus 385/95 R25' })[0].name, 'AR28+')
  assert.equal(filterMatches({ q: '17.5-25', code: 'L-2' })[0].size, '17.5X25')
})
test('three same-size Road EX variants keep their ply and quantity in the WhatsApp draft', () => {
  const rows = filterMatches({ size: '700X16', brand: 'GRI Sri Lanka' })
  assert.deepEqual(
    rows.map((t) => t.rating),
    ['10 PR', '12 PR', '14 PR'],
  )
  const text = quoteText(
    rows.map((t, i) => ({ id: t.id, qty: i + 1 })),
    'Deliver to Colombo',
  )
  assert.ok(text.includes('2 × GRI Sri Lanka Road EX II · 700X16 · 12 PR'))
  assert.ok(text.includes('3 × GRI Sri Lanka Road EX II · 700X16 · 14 PR'))
  assert.ok(text.includes('Deliver to Colombo'))
  assert.equal(storeNumber, '94715888111')
})
test('missing fields and suspect sizes do not become fitment claims', () => {
  const unknownSize = filterMatches({ size: unknown })
  assert.equal(unknownSize.length, 1)
  assert.equal(unknownSize[0].name, 'Grip EX R410 TL - R4')
  assert.ok(!sizes(inventory).includes(unknown))
  assert.equal(filterMatches({ q: 'SSB330' })[0].rim, '')
  assert.equal(filterMatches({ q: 'AR28' })[0].rating, unknown)
  assert.deepEqual(
    inventory.filter((p) => p.name === '302').map((t) => t.size),
    ['1000R20', '1100R20', '1200R20', '12R22.5'],
  )
})
test('the HMTP logo, category imagery, hero and wheel sequence are packaged', () => {
  for (const name of [
    'hmtp',
    'quarry',
    'transport',
    'machines',
    'sites',
    ...Array.from({ length: 114 }, (_, i) => 'spin/' + i),
  ])
    assert.ok(existsSync('public/' + name + '.webp'), name)
  for (const n of [4, 5, 9, 10, 12]) assert.ok(existsSync('public/brands/' + n + '.jpg'))
})
