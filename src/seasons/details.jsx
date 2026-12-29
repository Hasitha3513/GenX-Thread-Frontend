import React from 'react'
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i))
const sparkle = 'M0 -10 Q1 -1 7 0 Q1 1 0 10 Q-1 1 -7 0 Q-1 -1 0 -10Z'
const facets = 'M0 -12 L3 -4 L11 -4 L5 2 L7 10 L0 5 L-7 10 L-5 2 L-11 -4 L-3 -4Z'
const delay = (i) => ({ animationDelay: -i * 1.37 + 's' })

function Paint({ prefix }) {
  return (
    <defs>
      <linearGradient id={prefix + 'gold'} x2="1" y2="0">
        <stop stopColor="#743008" />
        <stop offset=".18" stopColor="#ffbf41" />
        <stop offset=".32" stopColor="#fff9cb" />
        <stop offset=".55" stopColor="#e99523" />
        <stop offset=".76" stopColor="#ffe799" />
        <stop offset="1" stopColor="#a34808" />
      </linearGradient>
      <linearGradient id={prefix + 'copper'} x2="0" y2="1">
        <stop stopColor="#ffb036" />
        <stop offset=".3" stopColor="#f7550c" />
        <stop offset=".7" stopColor="#9c1a19" />
        <stop offset="1" stopColor="#450d24" />
      </linearGradient>
      <radialGradient id={prefix + 'ember'}>
        <stop stopColor="#fffed0" />
        <stop offset=".22" stopColor="#ffc246" stopOpacity=".85" />
        <stop offset=".62" stopColor="#ff730a" stopOpacity=".23" />
        <stop offset="1" stopColor="#f74800" stopOpacity="0" />
      </radialGradient>
      {[
        ['ruby', '#ffb69b', '#fb433a', '#ba031f', '#590017', '#e54c48'],
        ['honey', '#ffffdc', '#ffdf80', '#e99824', '#8a380a', '#ffc74f'],
        ['jade', '#d8ffef', '#32c49d', '#087868', '#002632', '#1b8c74'],
      ].map(([id, a, b, c, d, e]) => (
        <radialGradient key={id} id={prefix + id} cx=".34" cy=".25" r=".79">
          <stop stopColor={a} />
          <stop offset=".2" stopColor={b} />
          <stop offset=".57" stopColor={c} />
          <stop offset=".86" stopColor={d} />
          <stop offset="1" stopColor={e} />
        </radialGradient>
      ))}
      <linearGradient id={prefix + 'fire'} x2="0" y2="1">
        <stop stopColor="#ff6720" />
        <stop offset=".5" stopColor="#ffda3d" />
        <stop offset=".8" stopColor="#fffede" />
        <stop offset="1" stopColor="#ffab1f" />
      </linearGradient>
    </defs>
  )
}

function Flake() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {repeat(6, (i) => (
        <path
          key={i}
          transform={'rotate(' + i * 60 + ')'}
          d="M0 0V-23 M-5 -18L0 -13 5 -18 M-4 -11L0 -7 4 -11 M0 -6L5 -3"
        />
      ))}
    </g>
  )
}

function Lamp({ paint }) {
  return (
    <>
      <g className="hm-flame">
        <circle cy="-24" r="67" fill={paint('ember')} />
        <path d="M0 -64C4 -41 -31 -21 0 -5C28 -15 11 -42 0 -64" fill={paint('fire')} />
        <path d="M-1 -37Q-15 -13 0 -6Q14 -17 -1 -37" fill="#fffde9" />
      </g>
      <ellipse cy="-1" rx="54" ry="9" fill="#f88d0d" stroke="#ffec95" strokeWidth="2" />
      <ellipse cy="-1" rx="42" ry="4" fill="#ffe18a" />
      <path
        d="M0 -2Q-49 14 -56 -5Q-43 31 0 33Q43 31 56 -5Q49 14 0 -2Z"
        fill={paint('copper')}
        stroke="#ffc95b"
        strokeWidth="1.8"
      />
      <path d="M-45 8Q-23 29 0 11Q23 29 45 8M-22 34H22" fill="none" stroke={paint('gold')} strokeWidth="3" />
      <path d="M-38 12Q0 43 38 12" stroke="#ffe995" strokeWidth="3" strokeDasharray="2 6" fill="none" />
      <path d={sparkle} fill="#fff4c1" transform="translate(0 13) scale(.8)" />
    </>
  )
}
function Fanous({ paint }) {
  return (
    <>
      <circle cy="26" r="55" fill={paint('ember')} className="hm-glow" />
      <path d="M0 -15Q-3 -5 -16 3L-23 10H23L16 3Q3 -5 0 -15M-22 52H22L0 71Z" fill={paint('gold')} />
      <path d="M-18 10H18V52H-18Z" fill="#044841" stroke={paint('gold')} strokeWidth="3" />
      {[-12, 0, 12].map((x) => (
        <path
          key={x}
          transform={'translate(' + x + ' 0)'}
          d="M0 14L-5 23V48H5V23Z"
          fill={paint('fire')}
          stroke="#efb34b"
          className="hm-glow"
        />
      ))}
      <path d="M-22 7H22M-22 54H22" stroke={paint('gold')} strokeWidth="5" strokeLinecap="round" />
      <path d={sparkle} fill="#fff5bf" transform="translate(0 75)" />
    </>
  )
}
export { repeat, sparkle, facets, delay, Paint, Flake, Lamp, Fanous }
