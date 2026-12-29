import React, { useState, useRef } from 'react'
import {
  Globe2,
  Box,
  MoveHorizontal,
  MessageCircle,
  Search,
  Crosshair,
  Play,
  Pause,
  RotateCcw,
  Mouse,
} from 'lucide-react'
import Globe from './Globe'
import { WheelStage } from './WheelStage'
import { WORLD, GUIDE } from './worldJourney'
import { vehicles } from './fitSequence'
import { Fittings, Profile, VehicleCopy } from './Fit'
import { useWorldMotion } from './useWorldMotion'

function WorldIntro({ active, position, stopped, open, guide }) {
  const [orientation, center] = useState(0)
  return (
    <div className="world-intro" inert={!active || guide}>
      <div className="space" aria-hidden="true" />
      <div className="weather" aria-hidden="true">
        {Array.from({ length: 36 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 61) % 100) + '%',
              top: ((i * 31) % 99) + '%',
              animationDelay: -i * 0.4 + 's',
              animationDuration: 4 + (i % 6) + 's',
            }}
          />
        ))}
      </div>
      <div className="orbital">
        <Globe active={active} key={orientation} position={position} stopped={stopped} />
        <div className="globe-mark" aria-hidden="true">
          <img src="/hmtp.webp" width="219" height="81" alt="" draggable="false" />
        </div>
      </div>
      <div className="world-inner wrap">
        <div className="world-copy">
          <div className="world-lines">
            <div className="kicker">
              <i className="slant" />
              Heavy Machinery Tyre Point
            </div>
            <h2>
              <span>A world</span> <em>of tyres.</em>
            </h2>
            <p>From bikes to mining trucks, ask us about any tyre. Send a size or model for a quote.</p>
          </div>
          <div className="actions">
            <button className="btn primary" onClick={() => open('request')}>
              <MessageCircle />
              Request a tyre
            </button>
            <a className="fit-skip" href="#finder">
              <Search />
              Tyre finder
            </a>
          </div>
        </div>
      </div>
      <div className="drag-hint">
        <MoveHorizontal />
        Drag to spin
        <button aria-label="Centre globe on Colombo" onClick={() => center((i) => i + 1)}>
          <Crosshair />
        </button>
      </div>
    </div>
  )
}

export function World({ open, shop, suspended }) {
  const { root, panel, position, index, mode, seek, reduced } = useWorldMotion()
  const [paused, pause] = useState(false)
  const start = useRef(null)
  const world = index === WORLD
  const guide = index === GUIDE
  const driving = mode === 'drive'
  const vehicle = vehicles[index] || vehicles[0]
  function swipe(e) {
    const s = start.current
    start.current = null
    if (!s) return
    const t = e.changedTouches[0],
      dx = t.clientX - s.clientX,
      dy = t.clientY - s.clientY
    if (Math.abs(dx) > 52 && Math.abs(dy) < Math.abs(dx) * 0.55) {
      const target = index + (dx < 0 ? 1 : -1)
      if (target >= WORLD && target < vehicles.length) seek(target)
    }
  }
  return (
    <section id="world" ref={root} className="world fit" aria-label="A world of tyres">
      <span id="guide" className="guide-anchor" aria-hidden="true" />
      <span id="fit" className="fit-anchor" aria-hidden="true" />
      <div
        ref={panel}
        className={'fit-panel' + (paused || reduced ? ' still' : '')}
        data-globe={!driving}
        data-mode={mode}
        data-vehicle={driving ? vehicle.id : undefined}
        onTouchStart={(e) => {
          start.current =
            e.target.closest('a,button,.orbital,.guide-model') || e.touches.length !== 1
              ? null
              : e.touches[0]
        }}
        onTouchEnd={swipe}
        onTouchCancel={() => {
          start.current = null
        }}
      >
        <Fittings />
        <div className="destinations" aria-hidden="true">
          {vehicles.map((v) => (
            <div className={'terrain terrain-' + v.id} key={v.id}>
              <div />
            </div>
          ))}
        </div>
        <WheelStage open={open} active={guide} position={position} />
        <WorldIntro
          active={!driving}
          guide={guide}
          stopped={paused || reduced || suspended}
          position={position}
          open={open}
        />
        <div className="fit-shell wrap">
          <div className="vehicle-copy" inert={!driving}>
            <VehicleCopy vehicle={vehicle} open={open} shop={shop} />
          </div>
          <div className="fit-controls">
            <div className="fit-hint">
              <Mouse />
              <span>Scroll to explore</span>
            </div>
            <div className="fit-options" role="group" aria-label="Explore tyres by vehicle">
              <i className="fit-track" aria-hidden="true" />
              <button aria-pressed={world} aria-label="Explore World" onClick={() => seek(WORLD)}>
                <Globe2 className="world-symbol" /> World
              </button>
              <button
                aria-pressed={guide}
                aria-label="Interactive 3D tyre guide"
                onClick={() => seek(GUIDE)}
              >
                <Box className="world-symbol" /> 3D
              </button>
              {vehicles.map(({ name, id, label }, i) => (
                <button
                  key={id}
                  aria-label={'Fit ' + name.toLowerCase() + ' tyre'}
                  aria-pressed={i === index}
                  onClick={() => seek(i)}
                >
                  <Profile id={id} />
                  {label}
                </button>
              ))}
            </div>
            {world ? (
              <button
                className="fit-again"
                aria-label={paused ? 'Play globe animation' : 'Pause globe animation'}
                onClick={() => pause((p) => !p)}
              >
                {paused ? <Play /> : <Pause />}
              </button>
            ) : guide ? (
              <button
                className="fit-again"
                aria-label={'Play ' + vehicle.name.toLowerCase() + ' fitting'}
                onClick={() => seek(0)}
              >
                <Play />
              </button>
            ) : (
              <button
                className="fit-again"
                aria-label="Replay arrival, tyre fitting and drive"
                title="Replay arrival, tyre fitting and drive"
                onClick={() => seek(index)}
              >
                <RotateCcw />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
