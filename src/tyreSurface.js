import { mix } from './fitSequence.js'
import { projectSurface } from './worldMorph.js'

const tau = 2 * Math.PI

// The sections of the rubber are traced from the same polar angles
// as the land. The inner lip meets the rim in the face-on render.
export function tyreSurface(c, R, shape) {
  const { fold, spin, front, side, light, metal, bead, halfWidth, pitches } = shape
  const lip = bead * fold
  const point = [0, 0, 0]
  c.save()
  c.scale(R, R)
  const air = c.createRadialGradient(0, 0, 0.84, 0, 0, 1.225)
  air.addColorStop(0, '#ffb62100')
  air.addColorStop(0.4, '#ff941961')
  air.addColorStop(0.66, '#ec760d1b')
  air.addColorStop(1, '#ff741300')
  c.globalAlpha = light * fold
  c.fillStyle = air
  c.beginPath()
  c.arc(0, 0, 1.23, 0, tau)
  c.fill()

  // A hollow barrel with a specular edge. The hole opens gradually
  // from the centre as both polar caps pull towards the bead.
  c.globalAlpha = (1 - metal) * Math.min(1, fold * 6)
  c.beginPath()
  c.ellipse(0, 0, front, 1, 0, 0, tau)
  c.moveTo(lip * front, 0)
  c.ellipse(0, 0, lip * front, lip, 0, 0, tau)
  const rubber = c.createLinearGradient(-0.32, -1, 0.45, 1)
  rubber.addColorStop(0, '#51341a')
  rubber.addColorStop(0.24, '#181715')
  rubber.addColorStop(0.57, '#09090a')
  rubber.addColorStop(0.95, '#1f1810')
  rubber.addColorStop(1, '#45260c')
  c.fillStyle = rubber
  c.fill('evenodd')

  const gold = c.createLinearGradient(-0.72, 0.73, 0.64, -0.91)
  gold.addColorStop(0, '#ffe290')
  gold.addColorStop(0.28, '#c76d10')
  gold.addColorStop(0.63, '#f6940b')
  gold.addColorStop(1, '#fff5c4')
  c.strokeStyle = gold
  function parallel(angle, weight, opacity) {
    const rho = Math.sin(angle)
    const radius = mix(rho, bead + (1 - bead) * rho * rho, fold)
    const depth = mix(1, 2 * halfWidth * rho, fold) * Math.cos(angle)
    c.beginPath()
    c.ellipse(depth * side, 0, radius * front, radius, 0, 0, tau)
    c.globalAlpha = opacity * light
    c.lineWidth = weight / R
    c.stroke()
  }
  parallel(0, 14, 0.17 * fold)
  parallel(0, 3.8, fold)
  parallel(Math.PI / 2, 2.2, fold)
  for (let i = 1; i < 13; i++)
    parallel((i * Math.PI) / 26, i === 2 || i === 10 ? 2 : 1, (i === 2 || i === 10 ? 0.7 : 0.31) * fold)

  // Trace a curved groove for each tread pitch of this model.
  c.beginPath()
  for (let k = 0; k < pitches; k++) {
    for (let j = 0; j <= 13; j++) {
      const v = j / 13
      const angle = mix(0.52, Math.PI / 2, v)
      const theta = (k * tau) / pitches + ((0.105 * v * v - 0.09) * 36) / pitches
      const rho = Math.sin(angle)
      projectSurface(point, rho * Math.cos(theta), rho * Math.sin(theta), Math.cos(angle), shape)
      if (!j) c.moveTo(point[0], point[1])
      else c.lineTo(point[0], point[1])
    }
  }
  c.globalAlpha = fold * light * 0.66
  c.lineWidth = 2.5 / R
  c.stroke()

  // Moving glints slide over the shoulder while the globe turns.
  const glint = c.createRadialGradient(0, 0, 0, 0, 0, 0.145)
  glint.addColorStop(0, '#ffffdb')
  glint.addColorStop(0.13, '#ffda77df')
  glint.addColorStop(0.47, '#ff960b55')
  glint.addColorStop(1, '#ff710000')
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = light * fold
  for (let j = 0; j < 3; j++) {
    const a = spin + (j * tau) / 3 - 0.88
    const r = j === 1 ? lip : 1
    c.beginPath()
    c.ellipse(0, 0, front * r, r, 0, a, a + 0.52)
    c.lineWidth = 3 / R
    c.stroke()
    c.save()
    c.translate(Math.cos(a) * front * r, Math.sin(a) * r)
    c.fillStyle = glint
    c.fillRect(-0.15, -0.15, 0.3, 0.3)
    c.restore()
  }
  c.restore()
}
