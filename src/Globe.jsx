import React, { useEffect, useRef } from 'react'
import land from './land.json'
import { projectSurface } from './worldMorph'
import { tyreSurface } from './tyreSurface'

const deg = Math.PI / 180,
  tau = 2 * Math.PI,
  R = 390,
  size = 1000
const unit = (lng, lat) => [
  Math.cos(lat * deg) * Math.sin(lng * deg),
  Math.sin(lat * deg),
  Math.cos(lat * deg) * Math.cos(lng * deg),
]
const dots = land.flatMap((spans, j) => {
  const lat = j - 85,
    step = 1.04 / Math.max(0.25, Math.cos(lat * deg)),
    points = []
  for (let i = 0; i < spans.length; i += 2) {
    const a = spans[i],
      b = spans[i + 1]
    for (let x = Math.ceil(a / step) * step; x < b; x += step) points.push(unit(x, lat))
  }
  return points
})
const pin = unit(79.8667, 6.966)
const routes = [
  [-2, 51],
  [14, 46],
  [37, -1],
  [28, -26],
  [56, 25],
  [136, 35],
  [109, 30],
  [106, 10],
  [140, -29],
  [113, -9],
  [76, 47],
  [-76, 39],
  [-53, -12],
].map(([lng, lat]) => {
  const origin = unit(lng, lat),
    d = Math.acos(
      Math.min(
        0.999,
        origin.reduce((sum, q, i) => sum + pin[i] * q, 0),
      ),
    )
  return Array.from({ length: 91 }, (_, i) => {
    const p = i / 90,
      k = (1 + Math.sin(p * Math.PI) * Math.min(0.38, d * 0.23)) / Math.sin(d)
    return origin.map((a, j) => k * (Math.sin((1 - p) * d) * a + Math.sin(p * d) * pin[j]))
  })
})
const net = []
for (let n = -75; n <= 75; n += 15) net.push(Array.from({ length: 121 }, (_, i) => unit(i * 3, n)))
for (let n = 0; n < 360; n += 15) net.push(Array.from({ length: 61 }, (_, i) => unit(n, i * 3 - 90)))
function sphere(c, longitude, t, shape) {
  const { fold, routes: links, light } = shape
  c.globalAlpha = 1
  c.setTransform(1, 0, 0, 1, 500, 500)
  c.clearRect(-500, -500, size, size)
  const a = longitude * deg,
    ca = Math.cos(a),
    sa = Math.sin(a),
    tilt = 28 * deg,
    ct = Math.cos(tilt),
    st = Math.sin(tilt)
  function project([x, y, z]) {
    const d = z * ca + x * sa
    return [(x * ca - z * sa) * R, (d * st - y * ct) * R, y * st + d * ct]
  }
  function circle(x, y, r, color, stroke = false) {
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    if (stroke) {
      c.strokeStyle = color
      c.stroke()
    } else {
      c.fillStyle = color
      c.fill()
    }
  }
  function glow(x, y, r, core, edge) {
    const g = c.createRadialGradient(x, y, 0.01, x, y, r)
    g.addColorStop(0, core)
    g.addColorStop(0.31, edge)
    g.addColorStop(1, 'rgba(255,134,12,0)')
    circle(x, y, r, g)
  }
  const surface = [0, 0, 0]
  if (fold < 1) {
    c.globalAlpha = (1 - fold) ** 3
    const air = c.createRadialGradient(0, 0, R, 0, 0, R + 96)
    air.addColorStop(0, 'rgba(246,143,19,.39)')
    air.addColorStop(0.2, 'rgba(242,124,14,.12)')
    air.addColorStop(1, 'rgba(219,112,19,0)')
    circle(0, 0, R + 96, air)
    const ocean = c.createRadialGradient(-90, 104, 7, 0, 0, R)
    ;['#040608', '#0c0e11', '#17181a', '#36240d', '#ed9e36'].forEach((color, i) =>
      ocean.addColorStop([0, 0.52, 0.9, 0.984, 1][i], color),
    )
    circle(0, 0, R, ocean)
    c.lineWidth = 1.35
    circle(0, 0, R, '#ffca77b8', true)
  }
  if (fold > 0) tyreSurface(c, R, shape)
  c.globalAlpha = 1 - fold
  if (fold < 1) {
    c.lineWidth = 1.15
    c.beginPath()
    for (const path of net) {
      let last = false
      for (const q of path) {
        const [x, y, z] = project(q)
        if (z >= 0) {
          if (fold) {
            projectSurface(surface, x / R, y / R, z, shape)
            if (last) c.lineTo(surface[0] * R, surface[1] * R)
            else c.moveTo(surface[0] * R, surface[1] * R)
          } else if (last) c.lineTo(x, y)
          else c.moveTo(x, y)
        }
        last = z >= 0
      }
    }
    c.strokeStyle = '#ffc15d2b'
    c.stroke()
  }
  c.globalAlpha = light * (1 - 0.32 * fold)
  const colors = ['#96642b', '#c68938', '#daa04c', '#edb359', '#ffcf73']
  for (const [x, y, z] of dots) {
    const d = z * ca + x * sa,
      depth = y * st + d * ct
    if (depth <= 0) continue
    let u = x * ca - z * sa,
      v = d * st - y * ct
    if (fold) {
      projectSurface(surface, u, v, depth, shape)
      u = surface[0]
      v = surface[1]
    }
    const br = depth * 0.7 + 0.22 + 0.13 * x - 0.24 * v + fold * 0.12
    u *= R
    v *= R
    const r = (1.1 + 1.06 * depth) * (1 - 0.25 * fold)
    c.fillStyle = colors[Math.min(4, Math.max(0, Math.floor(br * 5)))]
    c.fillRect(u - r, v - r, 2 * r, 2 * r)
  }
  if (!links) return
  c.globalAlpha = links
  for (const [index, path] of routes.entries()) {
    const start = project(path[0]),
      points = path.map(project)
    const part = ((t * 0.25 + index * 0.324) % 1) * 112
    c.beginPath()
    let last = false
    for (let i = 0; i < points.length; i++) {
      const [x, y, z] = points[i]
      const valid = z > 0 || x * x + y * y > R * R
      if (valid) {
        if (last) c.lineTo(x, y)
        else c.moveTo(x, y)
      }
      last = valid
    }
    c.strokeStyle = '#ffaf3f99'
    c.lineWidth = 1.8
    c.stroke()
    if (start[2] > 0) {
      glow(start[0], start[1], 19, '#ffcb54', '#ff95206b')
      circle(start[0], start[1], 3.6, '#fff4c9')
    }
    for (let j = 0; j < 16; j++) {
      const i = Math.floor(part) - j
      if (i < 1 || i >= 91) continue
      const [x, y, z] = points[i]
      if (z < 0 && x * x + y * y < R * R) continue
      c.beginPath()
      c.moveTo(...points[i - 1].slice(0, 2))
      c.lineTo(x, y)
      c.lineWidth = 3.9 - j * 0.14
      c.strokeStyle = 'rgba(255,235,157,' + (1 - j / 16) + ')'
      c.stroke()
      if (j === 0) glow(x, y, 20, '#fffeca', '#ffc04899')
    }
  }
  const [x, y, z] = project(pin)
  if (z > 0.04) {
    const pulse = (t * 0.7) % 1
    c.lineWidth = 3
    circle(x, y, 15 + 36 * pulse, 'rgba(255,188,45,' + (1 - pulse) + ')', true)
    glow(x, y, 51, '#ffea9d', '#ff9405b8')
    circle(x, y, 11, '#ffd349')
    circle(x, y, 5, '#fff')
    // Keep the city and its leader below the centred logo as the globe turns.
    const sign = x > 180 ? -1 : 1
    const u = x + sign * Math.min(60, 140 - sign * x),
      v = Math.max(150, y + 67)
    c.strokeStyle = '#fff6c9'
    c.lineWidth = 2
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.lineTo(u + sign * 15, v)
    c.stroke()
    const cx = u + sign * 121
    c.fillStyle = '#ffbd2a'
    c.beginPath()
    c.roundRect(cx - 108, v - 27, 216, 54, 27)
    c.fill()
    c.fillStyle = '#141416'
    c.font = 'bold 26px DM,Arial'
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.fillText('COLOMBO', cx, v + 1)
  }
  glow(250, -302, 94, '#fff8bf', '#ff9e2669')
}

export default function Globe({ active, position, stopped }) {
  const canvas = useRef(),
    state = useRef({ offset: 0, down: false, spin: 0 })
  useEffect(() => {
    const node = canvas.current,
      ctx = node.getContext('2d'),
      m = state.current
    let id = 0,
      visible = false,
      previous = 0,
      t = m.clock || 0,
      dirty = true
    function draw(now) {
      id = 0
      const { shape } = position.current
      if (!visible || document.hidden || !active || !shape.light) return
      if (now - previous >= 32 || dirty) {
        const dt = Math.min(0.06, Math.max(0, (now - previous) / 1000))
        previous = now
        if (!stopped && !m.down) {
          t += dt
          m.clock = t
          m.offset += m.spin * dt
          m.spin *= Math.exp(-4 * dt)
        }
        if (!stopped) m.pan = Math.sin(t * 0.22) * 14
        const yaw = 68 + m.offset + (m.pan || 0) + shape.longitude
        sphere(ctx, yaw, t, shape)
        node.setAttribute('aria-valuenow', String(Math.round(((((yaw + 180) % 360) + 360) % 360) - 180)))
        dirty = false
      }
      if (!stopped && !m.down && shape.fold < 1) id = requestAnimationFrame(draw)
    }
    function wake() {
      dirty = true
      if (!id) id = requestAnimationFrame(draw)
    }
    m.refresh = wake
    position.current.redraw = wake
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible) wake()
    })
    io.observe(node)
    document.addEventListener('visibilitychange', wake)
    return () => {
      position.current.redraw = null
      io.disconnect()
      cancelAnimationFrame(id)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [active, position, stopped])
  return (
    <canvas
      width={size}
      height={size}
      ref={canvas}
      role="slider"
      aria-valuemin={-180}
      aria-valuemax={180}
      aria-valuenow={70}
      aria-label="Rotate the globe. Use left and right arrows or Home to return to Colombo."
      tabIndex={active ? 0 : -1}
      onPointerDown={(e) => {
        const m = state.current
        m.down = true
        m.x = e.clientX
        m.time = e.timeStamp
        m.spin = 0
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const m = state.current
        if (!m.down) return
        const diff = ((m.x - e.clientX) * 172) / e.currentTarget.clientWidth
        m.offset += diff
        m.spin = Math.max(-170, Math.min(170, (diff * 650) / Math.max(12, e.timeStamp - m.time)))
        m.x = e.clientX
        m.time = e.timeStamp
        m.refresh()
      }}
      onLostPointerCapture={() => {
        state.current.down = false
        state.current.refresh()
      }}
      onKeyDown={(e) => {
        const m = state.current
        if (!['Home', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
        e.preventDefault()
        m.spin = 0
        m.offset = e.key === 'Home' ? 0 : m.offset + (['ArrowLeft', 'ArrowDown'].includes(e.key) ? -12 : 12)
        m.refresh()
      }}
      onDoubleClick={() => {
        state.current.offset = 0
        state.current.spin = 0
        state.current.refresh()
      }}
    />
  )
}
