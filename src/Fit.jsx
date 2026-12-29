import React from 'react'
import { Layers, MessageCircle, Search } from 'lucide-react'
import { vehicles } from './fitSequence'
import { rigs, bodyClip } from './fitRigs'
import './fit.css'

// Small side profiles stay legible at the narrowest phone width.
export function Profile({ id }) {
  const bodies = {
    bike: (
      <>
        <path d="M7 18h10l6-9h6l5 9M26 9l-3-6h-5m8 3h5l2 3M7 18l8-8 6-1M3 7l11 2 4 5L7 10" />
        <circle cx="7" cy="18" r="5" />
        <circle cx="34" cy="18" r="5" />
      </>
    ),
    car: (
      <>
        <path d="M5 18H2v-6l8-2 7-6h11l6 5 4 2v7h-4M13 18h13M11 10h22M22 5v5" />
        <circle cx="9" cy="18" r="4" />
        <circle cx="30" cy="18" r="4" />
      </>
    ),
    field: (
      <>
        <path d="M2 9h6l2-7h10l3 9 11 2 2 3M14 18h11M7 9h15M17 2v8m10 1V6" />
        <circle cx="9" cy="16" r="7" />
        <circle cx="9" cy="16" r="2" />
        <circle cx="31" cy="19" r="4" />
      </>
    ),
    freight: (
      <>
        <path d="M5 18H2V9l4-7h11v11h20v5h-2m-22 0h5M3 10h10V6H5" />
        <circle cx="9" cy="19" r="4" />
        <circle cx="23" cy="19" r="4" />
        <circle cx="32" cy="19" r="4" />
      </>
    ),
    quarry: (
      <>
        <path d="M4 18H1v-7h3V5h10l4 7h15l6-9H16L13 1H3m11 17h10M4 11h13" />
        <circle cx="9" cy="18" r="5" />
        <circle cx="30" cy="18" r="5" />
      </>
    ),
  }
  return (
    <svg
      viewBox="0 0 40 25"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {bodies[id]}
    </svg>
  )
}

// The wheel fork stays in front of the motorcycle wheel as it turns.
function Vehicle({ vehicle }) {
  const rig = rigs[vehicle.id]
  const ground = vehicle.hub[1] + vehicle.hub[2]
  return (
    <div className="fit-shot">
      <div className="fit-rig">
        <div
          className="fit-contact"
          style={{ top: ground, left: rig.bounds[0], width: rig.bounds[1] - rig.bounds[0] }}
        />
        {rig.axles.map(([cx, r]) => (
          <React.Fragment key={cx}>
            <i
              className="fit-shadow"
              style={{
                transform:
                  'translate(' + cx + 'px,' + ground + 'px) translate(-50%,-50%) scale(' + r / 100 + ')',
              }}
            />
            <canvas className="fit-axle" width="384" height="384" />
          </React.Fragment>
        ))}
        <img
          alt=""
          className="fit-body"
          width="1672"
          height="941"
          decoding="async"
          style={{ clipPath: bodyClip(rig) }}
        />
        <i className="fit-light" style={{ left: rig.lamp[0], top: rig.lamp[1] }} />
      </div>
      <i className="fit-shadow fit-road-shadow" />
      <canvas className="fit-road-wheel" width="384" height="384" />
      <div className="fit-target">
        <i />
      </div>
      <div className="fit-shadow fit-new-shadow" />
      <canvas className="fit-wheel" width="608" height="608" />
      <div className="fit-ring" />
    </div>
  )
}

export function Fittings() {
  return (
    <div className="fit-art" aria-hidden="true">
      {vehicles.map((v) => (
        <Vehicle key={v.id} vehicle={v} />
      ))}
    </div>
  )
}

export function VehicleCopy({ vehicle, shop, open }) {
  const request = () => open('request', { type: vehicle.type })
  return (
    <>
      <div className="fit-titles">
        <div className="kicker">
          <i className="slant" />A world of tyres
        </div>
        <h2 key={vehicle.id}>
          {vehicle.name} <em>Tyres.</em>
        </h2>
        <div className="actions">
          {vehicle.category ? (
            <>
              <button className="btn primary" onClick={() => shop({ category: vehicle.category })}>
                <Layers /> View tyres
              </button>
              <button className="fit-skip" onClick={request}>
                <MessageCircle />
                Request a tyre
              </button>
            </>
          ) : (
            <>
              <button className="btn primary" onClick={request}>
                <MessageCircle />
                Request a tyre
              </button>
              <a href="#finder" className="fit-skip">
                <Search />
                Tyre finder
              </a>
            </>
          )}
        </div>
      </div>
      <p className="fit-note">{vehicle.tip}</p>
    </>
  )
}
