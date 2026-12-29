import { vehicles, clamp, pose, placement, revolution } from './fitSequence.js'
import { rigs } from './fitRigs.js'

const px = (x) => x.toFixed(2) + 'px'
const move = (x, y) => 'translate3d(' + px(x) + ',' + px(y) + ',0)'
const centre = (x, y, r) => move(x, y) + ' translate(-50%,-50%) scale(' + r + ')'
const ready = (img) => img?.complete && img.naturalWidth
const file = (i, name) => '/fit/' + vehicles[i].id + '/' + name + '.webp'

// Sample the pre-lit wheel without moving the highlights around with the tyre.
// All the wheels on a vehicle share one sprite sheet, including tandem axles.
function wheelPainter(canvas) {
  const ctx = canvas.getContext('2d')
  const width = canvas.width
  let last
  function draw(image, tile, size) {
    if (!ready(image)) return
    const key = image.src + ':' + tile
    if (last === key) return
    ctx.clearRect(0, 0, width, width)
    ctx.drawImage(image, (tile % 6) * size, Math.floor(tile / 6) * size, size, size, 0, 0, width, width)
    last = key
  }
  function roll(angle, face, drive) {
    const { frame, residual } = revolution(angle)
    if (!frame || !ready(drive)) {
      draw(face, 0, 608)
      return angle
    }
    draw(drive, frame, 288)
    return residual
  }
  function position(x, y, radians, r) {
    canvas.style.transform = centre(x, y, (r * 2.18) / width) + ' rotate(' + radians + 'rad)'
  }
  return { draw, roll, position }
}

export function createShot(el, i, wake) {
  const vehicle = vehicles[i],
    rig = rigs[vehicle.id]
  const body = el.querySelector('.fit-rig'),
    scene = el.querySelector('.fit-body')
  const lamp = el.querySelector('.fit-light'),
    hub = el.querySelector('.fit-target')
  const oldCanvas = el.querySelector('.fit-road-wheel'),
    oldWheel = wheelPainter(oldCanvas),
    oldShadow = el.querySelector('.fit-road-shadow')
  const shadow = el.querySelector('.fit-new-shadow'),
    ring = el.querySelector('.fit-ring')
  const canvas = el.querySelector('.fit-wheel'),
    wheel = wheelPainter(canvas)
  const axles = [...el.querySelectorAll('.fit-axle')].map(wheelPainter)
  let closeup,
    sheet,
    face,
    drive,
    visible = false
  function preload(key) {
    const img = new Image()
    img.decoding = 'async'
    img.onload = img.onerror = wake
    img.src = file(i, key)
    return img
  }
  function prepare(nearby, animate) {
    if (!nearby) {
      if (sheet) sheet.onload = sheet.onerror = null
      if (drive) drive.onload = drive.onerror = null
      sheet = drive = null
      return
    }
    scene.onload = scene.onerror = wake
    if (!scene.hasAttribute('src')) scene.src = file(i, 'scene')
    face ??= preload(32)
    closeup ??= preload(0)
    if (animate) {
      sheet ??= preload('roll')
      drive ??= preload('drive')
    }
  }
  function render(p, stage) {
    const m = pose(p, i)
    if (!m.opacity) {
      if (visible) el.style.opacity = '0'
      visible = false
      return
    }
    visible = true
    el.style.opacity = m.opacity
    const a = placement(vehicle, stage, m)
    const { portrait } = stage
    // The foreground and background are separate. Only the chassis, axle
    // centres, running lights and ground shadows travel with the vehicle.
    body.style.transform =
      move(a.x + (portrait ? a.size : 0), a.y) + ' scale(' + a.sign * a.scale + ',' + a.scale + ')'
    const load = Math.sin(m.drive * Math.PI) * Math.exp(-m.drive * 2)
    const pitch = rig.direction * (0.31 * m.braking - 0.58 * load)
    scene.style.transform = 'rotate(' + pitch + 'deg)'
    lamp.style.opacity = m.light
    for (const [j, other] of axles.entries()) {
      const [cx, r] = rig.axles[j]
      const spin = other.roll((a.offset * a.sign) / (r * a.scale), face, drive)
      other.position(cx, vehicle.hub[1] + vehicle.hub[2] - r, spin, r)
    }
    // Carry a complete wheel into the studio. It rolls at road speed,
    // stops, then turns outward to reveal the hub for the replacement.
    const oldOpacity = 1 - clamp((m.removal - 0.25) / 0.75)
    oldCanvas.style.opacity = oldOpacity
    oldShadow.style.opacity = oldOpacity * 0.76
    if (oldOpacity) {
      const x = a.hubX + a.direction * a.target * 0.54 * m.removal
      const r = a.target * (1 + 0.33 * m.removal)
      let angle
      if (!m.removal || !ready(sheet)) {
        angle = oldWheel.roll(a.offset / a.target, face, drive)
      } else {
        const frame = 32 - 14 * m.removal
        const tile = Math.round(frame)
        if (tile === 32) oldWheel.draw(face, 0, 608)
        else oldWheel.draw(sheet, tile - 1, 416)
        angle = ((frame - tile) * Math.PI) / 32
      }
      oldWheel.position(x, a.floor - r + 0.19 * a.target * m.removal, angle, r)
      oldShadow.style.transform = centre(x, a.floor + 0.19 * a.target * m.removal, r / 100)
    }
    hub.style.transform = centre(a.hubX, a.hubY, a.target / 100) + ' rotate(' + m.turn * 70 + 'deg)'
    hub.style.opacity = m.removal * (1 - clamp(m.turn * 2.7 - 1.58))
    ring.style.transform = centre(a.hubX, a.hubY, (a.target / 100) * (0.9 + m.arrival * 0.43))
    ring.style.opacity = Math.sin(m.arrival * Math.PI) * 0.85
    paintWheel(
      a.wheelX,
      a.wheelY,
      a.radius,
      m.turn,
      clamp(m.reveal * 1.75),
      m.reveal * (0.94 - 0.18 * m.press),
      -1.22 * (1 - m.reveal),
      m.press >= 1 ? a.offset / a.radius : null,
    )
  }
  function paintWheel(x, y, radius, turn, opacity, shade, spin, driveAngle) {
    canvas.style.opacity = opacity
    shadow.style.opacity = shade
    if (!opacity) return
    if (driveAngle !== null) {
      spin = wheel.roll(driveAngle, face, drive)
    } else {
      const frame = turn * 32
      let f = Math.round(frame)
      if (f !== 0 && f !== 32 && !ready(sheet)) f = ready(closeup) && f < 16 ? 0 : 32
      if (f === 0 && !ready(closeup)) f = 32
      if (f === 32 && !ready(face)) f = 0
      if (f === 0 || f === 32) wheel.draw(f === 0 ? closeup : face, 0, 608)
      else wheel.draw(sheet, f - 1, 416)
      spin += ((frame - f) * Math.PI) / 32
    }
    wheel.position(x, y, spin, radius)
    const fitted = turn * turn
    canvas.style.filter =
      'brightness(' + (1 - fitted * 0.21) + ') contrast(1.055) blur(' + 0.82 * fitted + 'px)'
    shadow.style.transform = centre(x, y + radius, radius / 100)
  }
  return {
    prepare,
    hide() {
      if (visible) el.style.opacity = '0'
      visible = false
    },
    morphLimit() {
      if (!face?.complete || !closeup?.complete) return 0.47
      return sheet && !sheet.complete ? 0.62 : 1
    },
    canEnter() {
      return Boolean(face?.complete && scene.complete)
    },
    render,
    dispose() {
      for (const img of [scene, closeup, face, sheet, drive]) if (img) img.onload = img.onerror = null
    },
  }
}
