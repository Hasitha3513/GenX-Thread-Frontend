// One transparent canvas per visible banner. Particle depth controls wind, speed and focus.
function snowflake() {
  const flake = new Path2D()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * i) / 3
    const x = Math.cos(a),
      y = Math.sin(a)
    flake.moveTo(0, 0)
    flake.lineTo(x, y)
    flake.moveTo(x * 0.83 - y * 0.24, y * 0.83 + x * 0.24)
    flake.lineTo(x * 0.59, y * 0.59)
    flake.lineTo(x * 0.83 + y * 0.24, y * 0.83 - x * 0.24)
  }
  return flake
}

export function startWeather(canvas, season) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const snow = season === 'christmas'
  const rain = season === 'rain'
  const confetti = season === 'newyear' || season === 'eid'
  const stars = season === 'ramadan'
  const flake = snow && snowflake()
  const colors = confetti ? ['#ffab16', '#ffdf8e', '#fff8d6', '#fff'] : ['#ffde83', '#ff9240', '#fff6db']
  let w,
    h,
    particles,
    frame,
    last = 0,
    seconds = 0
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    const scale = Math.min(1.5, window.devicePixelRatio || 1)
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    const count = Math.max(14, Math.min(230, Math.round((w * h) / (snow || rain ? 5100 : 10700))))
    particles = Array.from({ length: count }, (_, i) => {
      const z = Math.random()
      return {
        x: Math.random(),
        y: Math.random(),
        z,
        spin: Math.random() * Math.PI * 2,
        crystal: snow && i % 12 === 0,
      }
    })
  }
  function draw(now) {
    frame = requestAnimationFrame(draw)
    if (now - last < 32) return
    seconds += Math.min(64, now - last) / 1000
    last = now
    ctx.clearRect(0, 0, w, h)
    ctx.lineCap = 'round'
    for (const [i, p] of particles.entries()) {
      const { z, spin } = p
      const wave = Math.sin(seconds * (0.3 + z * 0.27) + spin)
      const speed = rain ? 190 + z * 300 : stars ? 1.5 : snow || confetti ? 22 + z * z * 76 : -12 - z * 22
      const y = ((((p.y * (h + 42) + seconds * speed) % (h + 42)) + (h + 42)) % (h + 42)) - 21
      const drift = rain ? -y * 0.28 : wave * (8 + z * 25) + Math.sin(seconds * 0.42) * z * 25
      const x = ((p.x * (w + 60) + drift + w + 60) % (w + 60)) - 30
      // Keep the headline clear while the exposed film gets the full effect.
      const opacity = x < w * 0.44 && h > 155 ? 0.46 : 1
      if (rain) {
        ctx.globalAlpha = (0.1 + 0.31 * z) * opacity
        ctx.strokeStyle = '#c9e5ff'
        ctx.lineWidth = 0.6 + z * 0.68
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x - 3.5 * z - 2, y + 12 * z + 7)
        ctx.stroke()
      } else if (snow) {
        ctx.globalAlpha = (0.34 + 0.54 * z) * opacity
        ctx.fillStyle = '#fff'
        if (p.crystal) {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(spin + seconds * (z - 0.55))
          const r = 4.6 + z * 5
          ctx.scale(r, r)
          ctx.lineWidth = 1.2 / r
          ctx.strokeStyle = '#f7fcff'
          ctx.stroke(flake)
          ctx.restore()
        } else {
          const r = 0.7 + z * z * 2.1
          ctx.beginPath()
          ctx.arc(x, y, r, 0, Math.PI * 2)
          ctx.fill()
          if (z > 0.78) {
            ctx.globalAlpha *= 0.19
            ctx.beginPath()
            ctx.arc(x, y, r * 1.75, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      } else {
        ctx.globalAlpha = (0.2 + 0.65 * (0.5 + 0.5 * Math.sin(spin + seconds * 1.85))) * opacity
        ctx.fillStyle = colors[i % colors.length]
        ctx.save()
        ctx.translate(x, y)
        if (confetti) {
          ctx.rotate(spin + seconds * z * 2.6)
          ctx.fillRect(-2, -4, 4 * Math.cos(seconds * 2 + spin), 4 + z * 6)
        } else {
          const r = 0.85 + z * 1.5
          ctx.beginPath()
          ctx.arc(0, 0, r, 0, Math.PI * 2)
          ctx.fill()
          if (z > 0.68) {
            ctx.fillRect(-r * 2.5, -0.55, r * 5, 1.1)
            ctx.fillRect(-0.55, -r * 2.8, 1.1, r * 5.6)
          }
        }
        ctx.restore()
      }
    }
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  frame = requestAnimationFrame(draw)
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    ctx.clearRect(0, 0, w, h)
  }
}
