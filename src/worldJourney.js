import { vehicles, clamp, advance, still, rest, worldFrame } from './fitSequence.js'
import { advanceOrbit, ramp, worldShape } from './worldMorph.js'

export const WORLD = -2
export const GUIDE = -1
const last = vehicles.length - 1
const count = vehicles.length + 2

// Positions of the three deep links are measured from the same sticky panel.
// The guide is visited once. Each vehicle gets one native scroll interval.
export function destination(distance, guide, fit, travel) {
  const { world, raw } = worldFrame(distance, fit, travel)
  if (world) {
    return {
      index: distance < guide - 0.5 ? WORLD : GUIDE,
      open: clamp(distance / Math.max(1, guide)),
      inspect: clamp((distance - guide) / Math.max(1, fit - guide)),
    }
  }
  const index = Math.min(last, Math.floor(raw))
  return { index, fraction: clamp(raw - index) }
}
export function offsetFor(index, guide, fit, travel) {
  if (index === WORLD) return 0
  if (index === GUIDE) return guide
  return fit + ((index + 0.015) * travel) / vehicles.length
}
export function introFrame(open, inspect, exit = 0) {
  const shape = worldShape(0.62 * ramp(0, 0.8, open))
  const introCopy = 1 - ramp(0.32, 0.54, open)
  const studio = ramp(0.26, 1, exit)
  const caption = ramp(0.54, 0.74, open) * (1 - ramp(0, 0.56, exit))
  if (exit > 0) inspect = 0
  const angle = 14 * ramp(0.79, 1, open) + 90 * ramp(0, 0.41, inspect)
  const split = ramp(0.42, 0.76, inspect)
  return { shape, caption, angle, split, introCopy, studio }
}
export function initialStory() {
  return { mode: 'intro', index: WORLD, open: 0, inspect: 0, exit: 0, progress: 0 }
}
export function vehicleStory(index, stationary = false) {
  return { mode: 'drive', index, progress: stationary ? still(index) : index }
}
export function meterPosition(s) {
  const point =
    s.mode === 'intro'
      ? 0.5 + s.open + 0.45 * s.inspect * (1 - s.exit) + s.exit
      : s.index + 2.5 + 0.5 * (s.progress - s.index)
  return clamp(point / count)
}

// Only the opening scroll interval shows the globe. The guide reassembles
// into the studio, and the five visits then share a continuous backdrop.
export function tickStory(s, target, dt, { canEnter = true, stationary = false } = {}) {
  const next = target.index
  if (next < 0) {
    if (s.mode !== 'intro') Object.assign(s, initialStory(), { open: 1 })
    s.exit = stationary ? 0 : Math.max(0, s.exit - dt / 360)
    s.open = stationary ? target.open : advanceOrbit(s.open, target.open, dt * 1.7)
    s.inspect = stationary ? target.inspect : advanceOrbit(s.inspect, target.inspect, dt * 2.2)
    s.index = s.open >= 0.54 ? GUIDE : WORLD
    return s.exit > 0 || s.open !== target.open || s.inspect !== target.inspect
  }
  if (stationary) {
    Object.assign(s, vehicleStory(next, true))
    return false
  }
  if (s.mode === 'intro' && s.index === GUIDE) {
    s.open = 1
    s.exit = clamp(s.exit + dt / 510)
    if (s.exit < 1) return true
  }
  // Direct jumps and reverse visits start with the chosen vehicle off-screen.
  if (s.mode === 'intro' || next < s.index || next > s.index + 1) {
    Object.assign(s, vehicleStory(next))
    return true
  }
  if (!canEnter && s.progress === s.index) return false
  const end = s.index + rest
  if (s.progress < end) {
    s.progress = advance(s.progress, end, dt * (next > s.index ? 2.05 : 1))
    return true
  }
  // Hold the close-up until the next scroll interval, even after a long pause.
  if (next === s.index) return false
  Object.assign(s, vehicleStory(next))
  return true
}
