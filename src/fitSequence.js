import { rigs } from './fitRigs.js'

// Registration points on the 1672 × 941 studio plates, in image pixels.
// Each wheel meets the floor in the same plane as the tyres already installed.
// These illustrations show vehicle classes, never specific product fitments.
export const vehicles = [
  {
    id: 'bike',
    name: 'Motorcycle',
    label: 'Bike',
    tip: 'For a front or rear tyre quote, send your bike model and the size marked on the sidewall.',
    hub: [435, 638, 198],
    span: 0.637,
    type: 'Motorcycle or scooter',
  },
  {
    id: 'car',
    name: 'Car',
    label: 'Car',
    tip: 'For cars, vans and 4×4s, send the sidewall marking and vehicle model for a quote.',
    hub: [395, 645, 126],
    span: 0.674,
    type: 'Car, van or SUV',
  },
  {
    id: 'field',
    name: 'Tractor',
    label: 'Tractor',
    tip: 'Include both front and rear tyre sizes when you ask about a tractor tyre.',
    hub: [550, 616, 215],
    span: 0.714,
    type: 'Farm tractor or implement',
    category: 'Farm Tractors',
  },
  {
    id: 'freight',
    name: 'Prime mover',
    label: 'Truck',
    tip: 'Tell us which axle you need tyres for. Steer, drive and trailer positions can differ.',
    hub: [536, 714, 110],
    span: 0.707,
    type: 'Bus or road truck',
    category: 'Road Trucks',
  },
  {
    id: 'quarry',
    name: 'Mining truck',
    label: 'Mining',
    tip: 'For a quote, send the truck model, tyre size and the surface you haul on.',
    hub: [562, 611, 183],
    span: 0.706,
    type: 'Heavy machinery',
    category: 'Dump Trucks',
  },
]
export const clamp = (x) => Math.min(1, Math.max(0, x))
export const mix = (a, b, t) => a + (b - a) * t
const ease = (v) => {
  const x = clamp(v)
  return x * x * (3 - 2 * x)
}
// Each unit is one vehicle. A complete approach ends with all wheels on
// the floor. Only after the brakes settle do we expose the fitting point.
export const stopped = 0.15
export const removeAt = 0.19
export const ready = 0.29
export const seated = 0.46
export const launch = 0.6
export const cleared = 0.86
export const rest = 0.934
export const selected = (p) => Math.min(vehicles.length - 1, Math.max(0, Math.floor(p + 0.025)))
export const still = (i) => i + 0.57

// The first fitting and reverse scroll can be scrubbed. A forward handoff
// runs the next vehicle's full visit without ever moving the scroll bar.
export function goal(raw, playVisit = false) {
  const i = selected(raw)
  if (playVisit || raw - i >= 0.72) return i + rest
  return i + ready + 0.127 * clamp((raw - i - 0.06) / 0.66)
}

export function advance(p, target, dt, manual = false) {
  const delta = target - p
  if (Math.abs(delta) < 0.0001) return target
  const i = selected(p),
    next = selected(target)
  if (delta < 0) return mix(p, target, 1 - Math.exp(-dt / 95))
  // A long jump should still show the selected vehicle entering from
  // beyond the viewport, without queuing a reel of intermediate visits.
  if (next > i + 1) return next
  const onward = next > i
  const ms = rigs[vehicles[i].id].duration
  function to(start, end, duration) {
    return Math.min(target, i + end, p + (dt * (end - start)) / duration)
  }
  if (p < i) return to(-0.025, 0, 55)
  if (p < i + stopped) return to(0, stopped, ms * (onward ? 0.35 : 0.96))
  if (p < i + removeAt) return to(stopped, removeAt, onward ? 90 : 265)
  if (p < i + ready) return to(removeAt, ready, onward ? 185 : 545)
  if (p < i + seated) {
    if (target < i + seated) return mix(p, target, 1 - Math.exp(-dt / 66))
    return to(ready, seated, onward ? 210 : manual || i > 0 ? 780 : 620)
  }
  if (p < i + launch) return to(seated, launch, onward ? 115 : 510)
  if (p < i + cleared) return to(launch, cleared, ms * (onward ? 0.43 : 1))
  if (onward) return to(cleared, 1, 200)
  return to(cleared, rest, 275)
}

export function pose(p, i) {
  const t = p - i
  const enter = i === 0 ? 1 : ease((t + 0.06) / 0.07)
  const leave = i === vehicles.length - 1 ? 0 : ease((t - 0.94) / 0.07)
  const approach = clamp(t / stopped)
  // A rolling start with progressive braking. Speed reaches zero at the mark.
  const remaining = (1 - approach) ** 2 * (1 + 0.45 * approach)
  const removal = ease((t - removeAt) / 0.071)
  // Roll the replacement into view after the vehicle has stopped.
  const reveal = ease((t - 0.228) / (ready - 0.228))
  const turn = ease((t - ready) / 0.152)
  const press = ease((t - 0.419) / (seated - 0.419))
  const drive = clamp((t - launch) / (cleared - launch))
  const distance = drive * drive * (1.55 - 0.55 * drive)
  const braking = ease((t - 0.095) / 0.055) * (1 - ease((t - stopped) / 0.035))
  return {
    opacity: enter * (1 - leave),
    approach,
    remaining,
    braking,
    removal,
    reveal,
    turn,
    press,
    arrival: ease((t - 0.438) / 0.12),
    drive,
    distance,
    light: 1 - ease((t - 0.15) / 0.042) + ease((t - 0.54) / 0.075),
    detail: ease((t - 0.819) / 0.111),
  }
}

export function placement(vehicle, stage, motion) {
  const { width: w, height: h, portrait } = stage
  const { turn, press, reveal } = motion
  const [cx, cy, r] = vehicle.hub
  const rig = rigs[vehicle.id]
  const ratio = portrait ? Math.min(w, h * 0.68) : Math.min(w * vehicle.span, h * 1.365)
  const size = ratio * (portrait ? 1 + 0.04 * turn : 1 + 0.055 * turn)
  const scale = size / 1672
  const floor = portrait ? h * (0.56 + 0.047 * turn) : h * 0.703
  const origin = portrait ? (w - size) * 0.5 : w * 0.656 - size * 0.5 - w * 0.018 * turn
  const sign = portrait ? -1 : 1
  const direction = rig.direction * sign
  // Enter nose first and leave tail last. In portrait the whole vehicle
  // faces the other way. Allow for the gutters on ultra-wide displays.
  const margin = Math.max(0, ((stage.viewport || w) - w) / 2) + 0.06 * w
  const edge = (coord) => origin + scale * (portrait ? 1672 - coord : coord)
  const nose = edge(rig.bounds[rig.direction > 0 ? 1 : 0])
  const tail = edge(rig.bounds[rig.direction > 0 ? 0 : 1])
  const entry = (direction > 0 ? -margin : w + margin) - nose
  const exit = (direction > 0 ? w + margin : -margin) - tail
  const offset = entry * motion.remaining + exit * motion.distance
  const x = origin + offset
  const y = floor - scale * (cy + r)
  const hubX = x + scale * (portrait ? 1672 - cx : cx),
    hubY = y + scale * cy
  const target = scale * r
  const start = portrait ? Math.min(w * 0.202, h * 0.122) : Math.min(w * 0.136, h * 0.185)
  const originX = portrait ? w * 0.266 : w * 0.183
  const originY = portrait ? h * 0.826 - start : h * 0.803 - start
  const radius = mix(start, target, turn) * (1 + 0.052 * turn * (1 - press))
  const wheelX = mix(originX, hubX, turn) - (originX + start * 1.2) * (1 - reveal)
  const wheelY = mix(originY, hubY, turn) + Math.sin(turn * Math.PI) * h * 0.022
  return { x, y, size, hubX, hubY, target, radius, wheelX, wheelY, floor, offset, scale, direction, sign }
}

// Angle in radians, with the studio light held fixed in the Blender renders.
// The remainder supplies continuous sub-frame motion between the 24 views.
export function revolution(angle) {
  const steps = (angle * 12) / Math.PI
  const rounded = Math.round(steps)
  return { frame: ((rounded % 24) + 24) % 24, residual: ((steps - rounded) * Math.PI) / 12 }
}

// One continuous scroll range. The first interval belongs to the globe.
// The old #fit link lands exactly at the first vehicle in this range.
export function worldFrame(distance, intro, travel) {
  const world = distance < intro - 0.5
  const orbit = clamp(distance / Math.max(1, intro))
  const raw = clamp((distance - intro) / Math.max(1, travel)) * vehicles.length
  return { world, orbit, raw }
}
export function chapterOffset(i, intro, travel) {
  return i < 0 ? 0 : intro + ((i + 0.85) * travel) / vehicles.length
}
export function trackProgress(orbit, progress) {
  const point = progress == null ? 0.5 + orbit : 1.5 + progress
  return clamp(point / (vehicles.length + 1))
}
