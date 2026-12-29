import { clamp, mix } from './fitSequence.js'

const tau = Math.PI * 2
export function ramp(start, end, p) {
  const x = clamp((p - start) / (end - start))
  return x * x * (3 - 2 * x)
}

// Limit the speed of a wheel tick or a fast swipe, without consuming the
// scroll event. Every point on the way back has the same geometry.
export function advanceOrbit(value, target, dt) {
  const gap = target - value
  if (Math.abs(gap) < 0.0005) return target
  return value + Math.sign(gap) * Math.min(dt / 1560, Math.abs(gap) * (1 - Math.exp(-dt / 48)))
}

// Section of the loader tyre used by the interactive guide (art/wheel.py).
export function worldShape(p) {
  const fold = ramp(0.155, 0.48, p)
  const spin = -tau * ramp(0.15, 0.575, p)
  const tilt = 0.39 * Math.sin(Math.PI * ramp(0.215, 0.56, p))
  return {
    bead: 0.477,
    halfWidth: 0.37,
    pitches: 18,
    brand: 1 - ramp(0.035, 0.155, p),
    longitude: 335 * ramp(0, 0.48, p),
    routes: 1 - ramp(0.045, 0.205, p),
    fold,
    spin,
    cos: Math.cos(spin),
    sin: Math.sin(spin),
    front: Math.cos(tilt),
    side: Math.sin(tilt),
    metal: ramp(0.47, 0.58, p),
    light: 1 - ramp(0.495, 0.619, p),
  }
}

// Bend the visible hemisphere into the section of the selected tyre. A point
// at polar angle a travels to a point at pi - 2a on the elliptical tube.
// Its outer radius stays 1 while the bead and width vary by wheel.
// Reuse a single output vector across the map, parallels and tread mesh.
export function projectSurface(out, x, y, z, shape) {
  const rho2 = x * x + y * y
  const rho = Math.sqrt(rho2)
  const radius = mix(rho, shape.bead + (1 - shape.bead) * rho2, shape.fold)
  const depth = mix(z, 2 * shape.halfWidth * rho * z, shape.fold)
  const factor = rho > 1e-9 ? radius / rho : 0
  const u = rho > 1e-9 ? (x * shape.cos - y * shape.sin) * factor : radius
  out[0] = u * shape.front + depth * shape.side
  out[1] = (x * shape.sin + y * shape.cos) * factor
  out[2] = depth * shape.front - u * shape.side
  return out
}
