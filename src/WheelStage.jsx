import React, { useRef, useState, useEffect } from 'react'
import { Plus, Layers, BookOpen, MoveHorizontal, RotateCcw } from 'lucide-react'

const wrap = (n) => ((n % 90) + 90) % 90
const parts = [
  ['Tyre', 22, 38, 'The tread meets the ground. The size is marked on the sidewall.'],
  ['Rim', 55, 49, 'The rim holds the tyre. The last 25 in 23.5R25 gives its diameter in inches.'],
  ['Hub', 78, 47, 'The hub connects the wheel to the axle.'],
  ['Bolts', 91, 58, 'These fasteners hold the wheel to the hub.'],
]
// Only load the Blender views near the stage. Use a coarse turntable first.
export function WheelStage({ open, active, position }) {
  const root = useRef(),
    view = useRef(),
    drag = useRef(),
    state = useRef({ angle: 14, split: 0, target: 0, manual: false })
  const [exploded, split] = useState(false)
  const [inspect, enablePins] = useState(false)
  const [part, selectPart] = useState(0)
  function target(value, manual = true) {
    const m = state.current
    m.manual = manual
    m.target = value
    if (value) m.angle = 14
    split(value > 0.48)
  }
  useEffect(() => {
    const m = state.current,
      stage = root.current
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const cache = new Map()
    let live = true,
      near = false,
      wanted = false,
      loading = 0,
      raf = 0,
      shown = 0
    const order = [
      0,
      14,
      22,
      45,
      67,
      113,
      ...Array.from({ length: 18 }, (_, i) => i * 5),
      ...Array.from({ length: 24 }, (_, i) => 90 + ((i * 5) % 24)),
      ...Array.from({ length: 90 }, (_, i) => (14 + i * 7) % 90),
    ]
    const queue = [...new Set(order)]
    function load() {
      while (near && wanted && live && loading < 4 && queue.length) {
        const i = queue.shift(),
          img = new Image()
        loading++
        img.onload = img.onerror = () => {
          loading--
          if (!live) return
          if (img.naturalWidth) cache.set(i, img.src)
          paint()
          load()
        }
        img.src = '/spin/' + i + '.webp'
      }
    }
    function paint() {
      if (!live || !near) return
      let frame = m.split > 0.021 ? 89 + Math.round(m.split * 24) : wrap(Math.round(m.angle))
      if (!cache.has(frame)) {
        let delta = Infinity,
          best = 14
        for (const i of cache.keys()) {
          if (i >= 90 !== frame >= 90) continue
          const d = i >= 90 ? Math.abs(frame - i) : Math.min(wrap(frame - i), wrap(i - frame))
          if (d < delta) {
            delta = d
            best = i
          }
        }
        frame = best
      }
      enablePins(frame >= 111)
      if (frame !== shown && cache.has(frame)) {
        view.current.src = cache.get(frame)
        shown = frame
      }
      stage.style.setProperty('--split', m.split)
      view.current.parentElement.setAttribute('aria-valuenow', wrap(Math.round(m.angle)) * 4)
    }
    function tick() {
      raf = 0
      if (!near) return
      m.split = mq.matches ? m.target : m.split + (m.target - m.split) * 0.18
      if (Math.abs(m.target - m.split) < 0.008) m.split = m.target
      paint()
      if (m.split !== m.target) wake()
    }
    function wake() {
      if (!raf && near) raf = requestAnimationFrame(tick)
    }
    m.wake = wake
    // Use the shared section timeline. Dragging and the two view modes
    // override the scrub until the visitor leaves the guide.
    const bridge = position.current
    bridge.guide = (frame, interactive, reset = false) => {
      if (!interactive || reset) m.manual = false
      if (!m.manual) {
        m.angle = frame.angle
        m.target = frame.split
        split(m.target > 0.48)
      }
      // The globe and wheel share a sticky panel. Proximity alone can fetch all 114 frames.
      wanted = interactive || (frame.shape.metal > 0 && frame.studio < 1 && !navigator.connection?.saveData)
      load()
      wake()
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting
        if (near) {
          load()
          wake()
        } else m.manual = false
      },
      { rootMargin: '60px 0px -8%' },
    )
    io.observe(stage)
    mq.addEventListener('change', wake)
    return () => {
      live = false
      bridge.guide = null
      cancelAnimationFrame(raf)
      io.disconnect()
      mq.removeEventListener('change', wake)
    }
  }, [position])
  function rotate(n) {
    const m = state.current
    target(0)
    m.split = 0
    m.angle = wrap(n)
    m.wake()
  }
  function toggle() {
    target(exploded ? 0 : 1)
    state.current.wake()
  }
  return (
    <div className="lab" ref={root} role="region" aria-label="3D wheel explorer" inert={!active}>
      <div className="guide-inner wrap">
        <div className="guide-copy">
          <div className="kicker">
            <i className="slant" /> Interactive tyre guide
          </div>
          <h2>
            {exploded ? 'Wheel' : 'Heavy'} <em>{exploded ? 'parts.' : 'duty.'}</em>
          </h2>
          <div className="guide-text" aria-live="polite">
            {exploded ? (
              <p key={part}>
                <strong>{parts[part][0]}</strong> {parts[part][3]}
              </p>
            ) : (
              <p>
                <strong>23.5R25</strong> Turn this loader wheel or select Exploded view to see how the parts
                fit.
              </p>
            )}
          </div>
          <div className="actions">
            <button className="btn primary" onClick={toggle}>
              {exploded ? <RotateCcw /> : <Layers />}
              {exploded ? 'Reassemble' : 'Exploded view'}
            </button>
            <button className="fit-skip" onClick={() => open('guide')}>
              <BookOpen /> Tyre guide
            </button>
          </div>
        </div>
      </div>
      <div className="guide-axis">
        <div className="guide-dial" aria-hidden="true" />
        <div
          className="guide-model turntable"
          role="slider"
          tabIndex={0}
          aria-label="Rotate wheel with arrow keys"
          aria-valuemin="0"
          aria-valuemax="356"
          aria-valuenow="56"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, a: state.current.angle }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (drag.current) {
              const diff = e.clientX - drag.current.x
              if (Math.abs(diff) > 2) {
                rotate(drag.current.a + diff / (e.currentTarget.offsetWidth / 100))
                e.currentTarget.setAttribute('aria-valuenow', wrap(Math.round(state.current.angle)) * 4)
              }
            }
          }}
          onLostPointerCapture={() => (drag.current = null)}
          onKeyDown={(e) => {
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
              e.preventDefault()
              rotate(
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? 89
                    : state.current.angle + (['ArrowLeft', 'ArrowDown'].includes(e.key) ? -2 : 2),
              )
              e.currentTarget.setAttribute('aria-valuenow', wrap(Math.round(state.current.angle)) * 4)
            }
          }}
        >
          <img
            ref={view}
            loading="lazy"
            src="/spin/0.webp"
            alt="Illustrative 3D loader tyre, rim, hub and bolts"
            draggable="false"
          />
        </div>
        {inspect && (
          <div className="guide-model markers">
            {parts.map(([name, x, y], i) => (
              <button
                key={name}
                type="button"
                aria-label={'Inspect ' + name.toLowerCase()}
                aria-pressed={part === i}
                style={{ left: x + '%', top: y + '%' }}
                onClick={() => selectPart(i)}
              >
                <Plus />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="guide-hint">
        {inspect ? (
          <>
            <Plus /> Tap a marker
          </>
        ) : (
          <>
            <MoveHorizontal /> Drag to rotate
          </>
        )}
      </div>
    </div>
  )
}
