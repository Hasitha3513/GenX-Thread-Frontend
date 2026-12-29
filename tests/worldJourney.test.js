import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  vehicles,
  pose,
  placement,
  stopped,
  ready,
  seated,
  launch,
  rest,
  cleared,
} from '../src/fitSequence.js'
import {
  destination,
  offsetFor,
  initialStory,
  vehicleStory,
  tickStory,
  introFrame,
  meterPosition,
  WORLD,
  GUIDE,
} from '../src/worldJourney.js'

const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' vs ' + y)
const aim = (index, fraction = 0.015) => ({ index, fraction })
function settle(s, d, options) {
  let frames = 0
  while (tickStory(s, d, 16, options)) assert.ok(++frames < 1300, 'animation settles')
}

test('one guide appears in World before the first fit, with a single link from the 3D menu', () => {
  const app = readFileSync('src/app.jsx', 'utf8')
  const world = readFileSync('src/World.jsx', 'utf8')
  assert.doesNotMatch(app, /<WheelStage/)
  assert.equal(world.match(/<WheelStage /g).length, 1)
  assert.ok(world.indexOf('id="guide"') < world.indexOf('id="fit"'))
  assert.ok(world.indexOf('seek(WORLD)') < world.indexOf('seek(GUIDE)'))
  for (const size of [
    [270, 855, 2350],
    [440, 1290, 3100],
    [630, 2050, 4400],
  ]) {
    for (let i = WORLD; i < vehicles.length; i++) {
      const d = destination(Math.round(offsetFor(i, ...size)), ...size)
      assert.equal(d.index, i)
    }
    const s = initialStory()
    settle(s, destination(size[0], ...size))
    assert.equal(s.index, GUIDE)
    const start = introFrame(s.open, s.inspect)
    close(start.angle, 14)
    close(start.split, 0)
    close(start.shape.metal, 1)
    settle(s, destination(size[1] - 1, ...size))
    close(introFrame(s.open, s.inspect).split, 1)
    assert.equal(s.index, GUIDE)
    settle(s, destination(0, ...size))
    assert.equal(s.index, WORLD)
    assert.equal(s.open, 0)
  }
  for (let k = 0; k <= 100; k++) {
    const frame = introFrame(k / 100, 0)
    assert.equal(frame.introCopy * frame.caption, 0)
  }
})
test('only the opening globe displays the same HMTP logo as the site', () => {
  const view = readFileSync('src/World.jsx', 'utf8')
  assert.equal(view.match(/<Globe /g).length, 1)
  assert.match(
    view,
    /className="orbital">\s*<Globe [^>]*\/>\s*<div className="globe-mark"[^>]*>\s*<img src="\/hmtp.webp"/,
  )
  assert.match(readFileSync('src/ui.jsx', 'utf8'), /hmtp\.webp/)
  assert.equal(introFrame(0, 0).shape.brand, 1)
  for (const inspect of [0, 0.32, 0.75, 1]) {
    const s = initialStory()
    settle(s, { index: GUIDE, open: 1, inspect })
    let last = meterPosition(s)
    for (let k = 0; k < 60; k++) {
      tickStory(s, aim(0), 16)
      assert.ok(meterPosition(s) >= last)
      last = meterPosition(s)
      if (s.mode === 'drive') break
      const frame = introFrame(s.open, s.inspect, s.exit)
      assert.equal(frame.shape.light, 0)
      assert.equal(frame.shape.brand, 0)
      assert.equal(frame.split, 0)
    }
    assert.equal(s.mode, 'drive')
    assert.equal(s.index, 0)
  }
})
test('all five vehicles arrive, brake, fit, depart and hold the close-up without returning to World', () => {
  for (const dt of [16, 33, 50]) {
    const s = initialStory()
    settle(s, { index: GUIDE, open: 1, inspect: 1 })
    for (const [index] of vehicles.entries()) {
      const seen = new Set()
      let previous = 0
      for (let k = 0; k < 800; k++) {
        const running = tickStory(s, aim(index), dt)
        assert.ok(meterPosition(s) >= 0 && meterPosition(s) <= 1)
        if (s.mode === 'intro') {
          assert.equal(index, 0)
          assert.equal(s.index, GUIDE)
          continue
        }
        assert.equal(s.mode, 'drive')
        assert.equal(s.index, index)
        const phase = s.progress - index
        assert.ok(phase >= previous)
        previous = phase
        const m = pose(s.progress, index)
        if (phase <= stopped) {
          assert.equal(m.reveal, 0)
          seen.add('arrive')
        } else if (m.reveal > 0 && m.reveal < 1) {
          assert.equal(m.remaining, 0)
          seen.add('roll')
        } else if (phase >= seated && phase < launch && m.press === 1) seen.add('fit')
        else if (phase > launch && m.distance > 0 && phase < cleared) seen.add('drive')
        else if (phase >= cleared) seen.add('depart')
        if (!running) break
      }
      assert.deepEqual([...seen], ['arrive', 'roll', 'fit', 'drive', 'depart'])
      for (const part of [0.04, 0.8, 0.999, 0.015]) {
        assert.equal(tickStory(s, aim(index, part), 5000), false)
        assert.equal(s.index, index)
        assert.equal(s.mode, 'drive')
        assert.equal(s.progress, index + rest)
        assert.equal(pose(s.progress, index).detail, 1)
      }
    }
  }
})
test('all five replacement wheels enter after braking and seat on the axle on small and wide screens', () => {
  for (const [width, height, portrait, viewport = width] of [
    [320, 526, true],
    [390, 776, true],
    [1366, 728, false],
    [1800, 950, false, 2560],
  ]) {
    const layout = { width, height, portrait, viewport }
    for (const [i, v] of vehicles.entries()) {
      const before = placement(v, layout, pose(i + stopped, i))
      assert.ok(before.wheelX + before.radius < 0)
      let x = before.wheelX
      for (let step = 0; step <= 32; step++) {
        const a = placement(v, layout, pose(i + stopped + ((ready - stopped) * step) / 32, i))
        assert.ok(a.wheelX >= x - 0.00001)
        close(a.hubX, before.hubX)
        x = a.wheelX
      }
      assert.ok(x > 0)
      const end = placement(v, layout, pose(i + seated, i))
      close(end.wheelX, end.hubX)
      close(end.wheelY, end.hubY)
      close(end.radius, end.target)
    }
  }
})
test('slow assets, replay, jumps and reduced motion stay in the studio until the visitor goes back', () => {
  for (const [i] of vehicles.entries()) {
    const s = vehicleStory(i)
    settle(s, aim(i), { canEnter: false })
    assert.equal(s.progress, i)
    settle(s, aim(i))
    assert.equal(s.progress, i + rest)
    Object.assign(s, vehicleStory(i))
    assert.equal(s.progress, i)
    settle(s, aim(i), { stationary: true })
    assert.equal(s.mode, 'drive')
    assert.equal(pose(s.progress, i).press, 1)
    assert.equal(pose(s.progress, i).drive, 0)
  }
  const s = vehicleStory(0)
  for (const i of [4, 1, 0, 3, 2]) {
    tickStory(s, aim(i), 16)
    assert.equal(s.index, i)
    assert.equal(s.mode, 'drive')
    assert.equal(s.progress, i)
  }
  settle(s, { index: GUIDE, open: 1, inspect: 0 })
  assert.equal(introFrame(s.open, s.inspect).shape.light, 0)
  settle(s, { index: WORLD, open: 0, inspect: 0 })
  assert.equal(introFrame(s.open, s.inspect).shape.brand, 1)
})
test('crossing a threshold early lets the current visit clear before the next arrival', () => {
  for (let i = 0; i < vehicles.length - 1; i++) {
    const s = vehicleStory(i)
    let phase = 0
    for (let frame = 0; frame < 360 && s.index === i; frame++) {
      phase = s.progress - i
      tickStory(s, aim(i + 1), 16)
      assert.equal(s.mode, 'drive')
    }
    assert.ok(phase >= cleared)
    assert.equal(s.index, i + 1)
    assert.equal(s.progress, i + 1)
  }
})
