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

export function startWeather(canvas, effect) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const snow = ['snow', 'gust', 'crystals', 'flurry', 'goldsnow'].includes(effect)
  const rain = ['rain', 'shower', 'storm'].includes(effect)
  const confetti = effect === 'confetti' || effect === 'party'
  const stars = effect === 'stars' || effect === 'comets'
  const petals = effect === 'petals' || effect === 'blossoms'
  const wind = effect === 'gust' ? 56 : effect === 'storm' ? -72 : 0
  const density = effect === 'storm' ? 3900 : effect === 'shower' ? 11500 : snow || rain ? 5100 : 10700
  const flake = snow && snowflake()
  const colors = {
    party: ['#ff7393', '#76f1db', '#ffda55', '#bb99ff'],
    confetti: ['#ffab16', '#ffdf8e', '#fff8d6', '#fff'],
    blossoms: ['#ff5e3e', '#ffa92c', '#ff3826'],
    petals: ['#ffa6d1', '#ffd9af', '#fc64ac'],
    comets: ['#a1dcff', '#ecfaff', '#ffdc95'],
    embers: ['#ffb230', '#ff6338', '#ffe49c'],
  }[effect] || ['#ffde83', '#ff9240', '#fff6db']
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
    const count = Math.max(14, Math.min(230, Math.round((w * h) / density)))
    particles = Array.from({ length: count }, (_, i) => {
      const z = Math.random()
      return {
        x: Math.random(),
        y: Math.random(),
        z,
        spin: Math.random() * Math.PI * 2,
        crystal: snow && i % (effect === 'crystals' ? 3 : 12) === 0,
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
      const speed = rain
        ? 190 + z * 300
        : stars
          ? 1.5
          : petals || effect === 'flurry'
            ? 16 + z * 27
            : snow || confetti
              ? 22 + z * z * 76
              : -12 - z * 22
      const y = ((((p.y * (h + 42) + seconds * speed) % (h + 42)) + (h + 42)) % (h + 42)) - 21
      const drift = rain ? -y * 0.28 : wave * (8 + z * 25) + Math.sin(seconds * 0.42) * z * 25
      const projected = p.x * (w + 60) + drift + wind * seconds * (0.5 + z)
      const x = (((projected % (w + 60)) + w + 60) % (w + 60)) - 30
      // Keep the headline clear while the exposed film gets the full effect.
      const opacity = x < w * 0.44 && h > 155 ? 0.46 : 1
      if (rain) {
        ctx.globalAlpha = (0.1 + 0.31 * z) * opacity
        ctx.strokeStyle = effect === 'shower' ? '#fff3bb' : '#c9e5ff'
        ctx.lineWidth = 0.6 + z * 0.68
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x - 3.5 * z - 2, y + 12 * z + 7)
        ctx.stroke()
      } else if (snow) {
        ctx.globalAlpha = (0.34 + 0.54 * z) * opacity
        ctx.fillStyle = effect === 'goldsnow' && i % 3 ? '#ffda76' : '#fff'
        if (p.crystal) {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(spin + seconds * (z - 0.55))
          const r = 4.6 + z * 5
          ctx.scale(r, r)
          ctx.lineWidth = 1.2 / r
          ctx.strokeStyle = effect === 'crystals' ? '#bbf3ff' : '#f7fcff'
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
        if (petals) {
          ctx.rotate(spin + seconds * (0.7 + z))
          ctx.beginPath()
          ctx.ellipse(0, 0, 2 + z * 4, 1 + z * 1.8, 0, 0, Math.PI * 2)
          ctx.fill()
        } else if (confetti) {
          ctx.rotate(spin + seconds * z * 2.6)
          ctx.fillRect(-2, -4, 4 * Math.cos(seconds * 2 + spin), 4 + z * 6)
        } else {
          const r = 0.85 + z * 1.5
          ctx.beginPath()
          ctx.arc(0, 0, r, 0, Math.PI * 2)
          ctx.fill()
          if (effect === 'embers') ctx.fillRect(-0.65, 0, 1.3, z * 6)
          else if (z > 0.68) {
            ctx.fillRect(-r * 2.5, -0.55, r * 5, 1.1)
            ctx.fillRect(-0.55, -r * 2.8, 1.1, r * 5.6)
          }
        }
        ctx.restore()
      }
    }
    if (effect === 'comets') {
      const t = (seconds % 5) / 1.4
      if (t < 1) {
        ctx.globalAlpha = Math.sin(t * Math.PI) * 0.74
        ctx.strokeStyle = '#cfe9ff'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(w * (0.86 - 0.57 * t), h * t * 0.7)
        ctx.lineTo(w * (0.86 - 0.57 * t) + 36, h * t * 0.7 - 20)
        ctx.stroke()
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
