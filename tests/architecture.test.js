import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boundary, cycles } from '../scripts/architecture.mjs'
test('forbids feature internals and upward imports', () => {
  assert.ok(boundary('features/auth/index.ts', 'features/payroll/form.tsx'))
  assert.ok(boundary('components/ui/B.tsx', 'features/auth/index.ts'))
  assert.ok(boundary('domain/cart.ts', 'services/api/client.ts'))
  assert.ok(boundary('services/api/x.ts', 'app/App.tsx'))
  assert.equal(boundary('features/auth/index.ts', 'features/payroll/index.ts'), '')
  assert.equal(boundary('features/auth/index.ts', 'features/auth/form.tsx'), '')
})
test('reports dependency cycles without rejecting a shared dependency', () => {
  assert.equal(
    cycles(
      new Map([
        ['x', ['z']],
        ['a', ['z']],
      ]),
    ).length,
    0,
  )
  assert.deepEqual(
    cycles(
      new Map([
        ['a', ['b']],
        ['b', ['c']],
        ['c', ['a']],
      ]),
    ),
    ['a → b → c → a'],
  )
})
