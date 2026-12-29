import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  vehicles,
  selected,
  pose,
  placement,
  stopped,
  removeAt,
  ready,
  seated,
  goal,
  advance,
  launch,
  cleared,
  rest,
  revolution,
  worldFrame,
  chapterOffset,
  trackProgress,
} from '../src/fitSequence.js'
import { rigs } from '../src/fitRigs.js'
import { inventory } from '../src/catalogue.js'
import { enquiryTypes } from '../src/vehicleGroups.js'

test('one World section holds the globe and all five fittings before the finder', () => {
  const app = readFileSync('src/app.jsx', 'utf8')
  assert.match(app, /<Hero [^>]+>\s*<World [^>]+>\s*<Finder /)
  const world = readFileSync('src/World.jsx', 'utf8')
  assert.equal(world.match(/<section\s/g).length, 1)
  assert.match(world, /id="world"/)
  assert.match(world, /id="fit"/)
  assert.match(world, /<WorldIntro\s/)
  assert.match(world, /<Fittings/)
  assert.equal(world.match(/className="fit-options"/g).length, 1)
  assert.ok(readFileSync('public/fit/highway.webp').length > 100000)
  assert.deepEqual(
    vehicles.map((v) => v.id),
    ['bike', 'car', 'field', 'freight', 'quarry'],
  )
  for (const v of vehicles) {
    if (v.category) assert.ok(inventory.some((item) => item.category === v.category))
    assert.ok(enquiryTypes.includes(v.type), v.type)
  }
})
test('all five studios and 3D turns are packaged in WebP format', () => {
  assert.equal(readFileSync('public/fit/studio.webp').toString('ascii', 8, 12), 'WEBP')
  for (const v of vehicles)
    for (const f of ['scene', '0', '32', 'roll', 'drive']) {
      const path = 'public/fit/' + v.id + '/' + f + '.webp'
      const data = readFileSync(path)
      assert.equal(data.toString('ascii', 8, 12), 'WEBP', path)
      if (f === 'roll' || f === 'drive') assert.ok(data.length > 100000)
    }
})
test('forward and reverse scroll cover the whole sequence without blank transitions', () => {
  for (let n = 0; n <= 500; n++) {
    const p = n / 100
    const layers = vehicles.map((_, i) => pose(p, i).opacity)
    assert.ok(Math.abs(layers.reduce((a, b) => a + b) - 1) < 1e-7)
    assert.ok(layers[selected(p)] >= 0.49999)
  }
  assert.equal(selected(5), 4)
  assert.equal(pose(5, 4).press, 1)
})
test('each tyre rolls onto the axle, stays centred and clears the viewport edges', () => {
  for (const [width, height, portrait] of [
    [1366, 728, false],
    [1440, 878, false],
    [1080, 610, false],
    [390, 776, true],
    [320, 582, true],
    [812, 1030, true],
  ]) {
    const stage = { width, height, portrait }
    for (const [i, v] of vehicles.entries()) {
      let prior = 0
      for (let t = 0; t <= 100; t++) {
        const m = pose(i + ready + ((launch - ready) * t) / 100, i)
        const a = placement(v, stage, m)
        assert.ok(m.turn >= prior)
        prior = m.turn
        assert.ok(a.wheelX >= a.radius && a.wheelX + a.radius <= width)
        assert.ok(a.wheelY >= a.radius && a.wheelY + a.radius <= height)
      }
      const end = placement(v, stage, pose(i + seated, i))
      assert.ok(Math.abs(end.hubX - end.wheelX) < 0.01)
      assert.ok(Math.abs(end.hubY - end.wheelY) < 0.01)
      assert.ok(Math.abs(end.target - end.radius) < 0.01)
    }
  }
})

test('one scroll trigger mounts, pauses, drives and holds until the next scroll', () => {
  for (const [i] of vehicles.entries()) {
    const target = goal(i + 0.76)
    assert.equal(target, i + rest)
    let p = goal(i + 0.68)
    let hold = 0,
      driving = 0
    for (let frame = 0; frame < 260; frame++) {
      const next = advance(p, target, 16)
      assert.ok(next >= p && next <= target)
      p = next
      const motion = pose(p, i)
      assert.equal(motion.opacity, 1)
      assert.equal(selected(p), i)
      if (p >= i + seated && p < i + launch) hold += 16
      if (p > i + launch && p < i + cleared) {
        driving += 16
        assert.equal(motion.press, 1)
      }
      if (i < vehicles.length - 1) assert.equal(pose(p, i + 1).opacity, 0)
    }
    assert.ok(hold >= 475 && driving >= 940)
    assert.equal(p, target)
    assert.equal(pose(p, i).detail, 1)
    if (i === vehicles.length - 1) continue
    for (let f = 0; f < 100; f++) p = advance(p, goal(i + 1.07), 16)
    assert.equal(selected(p), i + 1)
    assert.equal(pose(p, i + 1).opacity, 1)
    assert.equal(pose(p, i + 1).press, 0)
  }
})

test('all running wheels stay attached and the entire vehicle leaves even on wide screens', () => {
  for (const [width, height, portrait, viewport = width] of [
    [1366, 728, false],
    [1800, 950, false, 2560],
    [390, 776, true],
    [320, 582, true],
  ]) {
    const layout = { width, height, portrait, viewport }
    for (const [i, v] of vehicles.entries()) {
      const rig = rigs[v.id]
      let prior = 0
      for (let n = 0; n <= 100; n++) {
        const p = i + launch + ((cleared - launch) * n) / 100
        const a = placement(v, layout, pose(p, i))
        assert.ok(Math.abs(a.wheelX - a.hubX) < 0.001 && Math.abs(a.wheelY + a.radius - a.floor) < 0.001)
        assert.ok(a.direction * a.offset >= prior)
        prior = a.direction * a.offset
        for (const [cx, r] of [...rig.axles, [v.hub[0], v.hub[2]]]) {
          const angle = a.offset / (a.scale * r)
          const { frame, residual } = revolution(angle)
          const renderAngle = (frame * Math.PI) / 12 + residual
          assert.ok(frame >= 0 && frame < 24 && Math.abs(residual) <= Math.PI / 24 + 1e-9)
          assert.ok(
            Math.abs(Math.cos(angle) - Math.cos(renderAngle)) < 1e-7 &&
              Math.abs(Math.sin(angle) - Math.sin(renderAngle)) < 1e-7,
          )
          if (n === 100) {
            const cxScreen = a.x + (portrait ? 1672 - cx : cx) * a.scale + (viewport - width) / 2
            assert.ok(a.direction > 0 ? cxScreen - a.scale * r > viewport : cxScreen + a.scale * r < 0)
          }
        }
        if (n === 100)
          for (const edge of rig.bounds) {
            const x = a.x + (portrait ? 1672 - edge : edge) * a.scale + (viewport - width) / 2
            assert.ok(a.direction > 0 ? x > viewport : x < 0)
          }
      }
    }
  }
})

test('continued scrolling through one handoff clears the previous vehicle before the next appears', () => {
  for (let i = 0; i < vehicles.length - 1; i++) {
    let p = i + seated
    const target = goal(i + 1.15)
    for (let j = 0; j < 260; j++) {
      p = advance(p, target, 16)
      if (pose(p, i + 1).opacity > 0) assert.equal(pose(p, i).drive, 1)
    }
    assert.equal(p, target)
  }
})

test('the nose starts outside the viewport and every wheel rolls in before the stop', () => {
  for (const [width, height, portrait, viewport = width] of [
    [1366, 728, false],
    [1800, 950, false, 2560],
    [390, 776, true],
    [320, 582, true],
    [812, 1030, true],
  ]) {
    const stage = { width, height, portrait, viewport }
    for (const [i, vehicle] of vehicles.entries()) {
      const rig = rigs[vehicle.id]
      const initial = placement(vehicle, stage, pose(i, i))
      const centre = (cx, a) => a.x + (portrait ? 1672 - cx : cx) * a.scale + (viewport - width) / 2
      for (const x of rig.bounds) {
        assert.ok(initial.direction === 1 ? centre(x, initial) < 0 : centre(x, initial) > viewport)
      }
      const hubs = [...rig.axles, [vehicle.hub[0], vehicle.hub[2]]]
      for (const [x, r] of hubs) {
        const edge = centre(x, initial) + initial.direction * r * initial.scale
        assert.ok(initial.direction === 1 ? edge < 0 : edge > viewport)
      }
      let last = initial,
        speed = Infinity
      for (let n = 1; n <= 100; n++) {
        const m = pose(i + (n * stopped) / 100, i),
          a = placement(vehicle, stage, m)
        const distance = (a.x - last.x) * a.direction
        assert.ok(distance > 0 && distance < speed)
        assert.ok(Math.abs(a.hubY + a.target - a.floor) < 1e-8)
        assert.equal(m.removal, 0)
        assert.equal(m.reveal, 0)
        assert.equal(m.turn, 0)
        for (const [x, r] of hubs) {
          const angle = a.offset / (r * a.scale)
          const previous = last.offset / (r * last.scale)
          assert.ok(Math.abs((angle - previous) * r * a.scale - (centre(x, a) - centre(x, last))) < 1e-7)
        }
        speed = distance
        last = a
      }
      assert.ok(Math.abs(last.offset) < 1e-7 && speed < 0.5)
      for (const x of rig.bounds) assert.ok(centre(x, last) > 0 && centre(x, last) < viewport)
      const paused = placement(vehicle, stage, pose(i + removeAt, i))
      assert.ok(Math.abs(paused.hubX - last.hubX) < 1e-5)
    }
  }
})
test('a forward visit brakes, changes the wheel, drives out and waits for another gesture', () => {
  for (const [i] of vehicles.entries()) {
    const target = goal(i + 0.04, true)
    let p = i === 0 ? 0 : i - 1 + rest
    let pause = 0,
      approach = 0,
      exchange = 0,
      drive = 0
    for (let n = 0; n < 450; n++) {
      const prior = p
      p = advance(p, target, 16)
      assert.ok(p >= prior && p <= target)
      if (p < i) continue
      const m = pose(p, i)
      if (p < i + stopped) approach += 16
      else if (p < i + removeAt) {
        pause += 16
        assert.ok(m.remaining < 1e-8 && m.removal === 0 && m.turn === 0)
      } else if (p < i + seated) {
        exchange += 16
        assert.ok(m.remaining < 1e-8 && m.drive === 0)
        if (m.turn > 0) assert.ok(m.removal === 1 && m.reveal > 0.999)
      } else if (p > i + launch && p < i + cleared) {
        drive += 16
        assert.ok(m.press === 1 && m.removal === 1)
      }
      if (i < vehicles.length - 1) assert.equal(pose(p, i + 1).opacity, 0)
    }
    assert.ok(approach >= 900 && pause >= 250 && exchange >= 1100 && drive >= 950)
    assert.equal(p, i + rest)
    assert.equal(pose(p, i).detail, 1)
  }
})
test('rapid jumps and replay both start outside the stage', () => {
  for (let i = 2; i < vehicles.length; i++) {
    const target = goal(i + 0.12, true)
    const start = advance(0.2, target, 16)
    assert.equal(start, i)
    assert.equal(pose(start, i).remaining, 1)
    const replay = advance(i, goal(i + 0.85), 16, true)
    assert.ok(pose(replay, i).remaining > 0.95)
  }
})
test('World and #fit share one continuous scroll range in both directions', () => {
  for (const [lead, travel] of [
    [320, 2700],
    [456, 3629],
    [680, 5000],
  ]) {
    assert.equal(worldFrame(0, lead, travel).world, true)
    assert.equal(worldFrame(lead - 1, lead, travel).world, true)
    const first = worldFrame(lead, lead, travel)
    assert.equal(first.world, false)
    assert.equal(first.raw, 0)
    assert.equal(trackProgress(1, null), trackProgress(1, 0))
    assert.equal(chapterOffset(-1, lead, travel), 0)
    assert.equal(trackProgress(1, 4 + rest), 1)
    for (const i of [0, 1, 2, 3, 4, 3, 2, 1, 0]) {
      const point = chapterOffset(i, lead, travel)
      const { world, raw } = worldFrame(Math.round(point), lead, travel)
      assert.equal(world, false)
      assert.equal(selected(raw), i)
      assert.equal(goal(raw), i + rest)
    }
  }
})
