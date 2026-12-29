import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { vehicleGroups, vehicleTypes, enquiryTypes, vehicleDestination } from '../src/vehicleGroups.js'
import { machines, filterMatches } from '../src/catalogue.js'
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
    const { catalogue } = vehicleDestination(name)
    assert.equal(catalogue, name)
    assert.ok(filterMatches({ category: catalogue }).length)
  }
})
test('Unlisted vehicles preselect the exact enquiry vehicle without making a stock claim', () => {
  for (const name of vehicleTypes.slice(machines.length)) {
    const { request } = vehicleDestination(name)
    assert.equal(request, name)
    assert.ok(enquiryTypes.includes(request))
    assert.ok(enquiryText({ type: request, mark: 'Sample' }).includes('Vehicle: ' + name + '\n'))
  }
})
test('Only listings published at the selected branch open filtered store results', () => {
  const name = 'SUVs & 4×4s'
  const root = {
    products: [{ category: name, active: false }],
    branches: [{ branchId: 'BR1', products: [{ category: name, active: true }] }],
  }
  for (const branch of ['HQ', 'BR2'])
    assert.deepEqual(vehicleDestination(name, root, branch), { request: name })
  const link = new URL(vehicleDestination(name, root, 'BR1').store, 'https://example.org')
  assert.equal(link.pathname, '/store/')
  assert.equal(link.searchParams.get('category'), name)
  assert.deepEqual(vehicleDestination('Vans', root, 'BR1'), { request: 'Vans' })
})
