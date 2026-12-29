import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceOrbit, worldShape, projectSurface } from '../src/worldMorph.js'

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' vs ' + b)

test('the land starts on a globe and folds over the sidewall without changing the outside diameter', () => {
  const start = worldShape(0)
  const tyre = worldShape(0.62)
  assert.ok(tyre.longitude - start.longitude > 300)
  for (let j = 0; j <= 16; j++) {
    const theta = (j * Math.PI) / 8
    const u = Math.cos(theta),
      v = Math.sin(theta)
    for (let i = 0; i <= 32; i++) {
      const a = (i * Math.PI) / 64
      const dot = [Math.sin(a) * u, Math.sin(a) * v, Math.cos(a)]
      const original = projectSurface([], ...dot, start)
      for (let k = 0; k < 3; k++) close(original[k], dot[k])
      const [x, y, z] = projectSurface([], ...dot, tyre)
      const r = Math.hypot(x, y)
      close(r, 0.7385 - 0.2615 * Math.cos(2 * a))
      close(z, 0.37 * Math.sin(2 * a))
      if (i === 32) close(r, 1)
      if (i === 0) close(r, 0.477)
    }
  }
})

test('the brand fades before the fold, and the loader wheel takes over without a gap', () => {
  const start = worldShape(0)
  assert.equal(start.brand, 1)
  assert.equal(start.pitches, 18)
  assert.equal(worldShape(0.62).light, 0)
  assert.equal(worldShape(0.62).metal, 1)
  let brand = start.brand
  for (let i = 0; i <= 620; i++) {
    const shape = worldShape(i / 1000)
    assert.ok(shape.brand <= brand)
    assert.equal(shape.brand * shape.fold, 0)
    assert.ok(shape.metal + shape.light >= 0.999)
    brand = shape.brand
  }
})

test('a flick still displays every phase, then reverses back to the original globe', () => {
  for (const dt of [8, 16, 33, 50]) {
    let p = 0
    for (const target of [1, 0, 0.47, 0.28, 1]) {
      const phases = new Set()
      const start = p
      for (let n = 0; n < 300 && p !== target; n++) {
        const next = advanceOrbit(p, target, dt)
        assert.ok(Math.abs(next - p) <= dt / 1560 + 1e-9)
        assert.ok(Math.abs(next - target) < Math.abs(p - target))
        const shape = worldShape(next)
        if (shape.fold > 0 && shape.fold < 1) phases.add('bend')
        if (shape.metal > 0 && shape.light > 0) phases.add('rim')
        if (shape.brand > 0 && shape.brand < 1) phases.add('logo fade')
        p = next
      }
      assert.equal(p, target)
      if (Math.abs(start - target) === 1) assert.equal(phases.size, 3)
    }
  }
})
