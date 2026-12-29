import React, { useId } from 'react'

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

function Christmas({ paint }) {
  return (
    <>
      <g fill="none" stroke={paint('gold')} strokeWidth="1.2">
        <path d="M-12 -4 Q76 83 174 28T330 10" />
        <path d="M74 -8 Q199 99 312 2" opacity=".55" />
      </g>
      {repeat(13, (i) => {
        const t = i / 12
        const y = (1 - t) ** 2 * -4 + 2 * (1 - t) * t * 83 + t * t * 28
        return (
          <g key={i} transform={'translate(' + (-12 + 176 * t + 10 * t * t) + ' ' + y + ')'}>
            <g className="hm-twinkle" style={delay(i)}>
              <circle r="12" fill={paint('ember')} />
              <circle r="2.1" fill="#fff8c9" />
            </g>
          </g>
        )
      })}
      {[
        [54, 79, 0.57, 'honey'],
        [258, 73, 0.59, 'ruby'],
        [190, 99, 0.79, 'jade'],
        [115, 117, 1, 'ruby'],
      ].map(([x, y, s, tone], i) => (
        <g key={x} transform={'translate(' + x + ' 0)'}>
          <g className="hm-swing" style={delay(i)}>
            <path stroke="#ffdf98" strokeWidth="1.4" d={'M0 ' + [36, 12, 22, 41][i] + 'V' + y} />
            <g transform={'translate(0 ' + y + ') scale(' + s + ')'}>
              <circle cy="-53" r="5" stroke="#ffdd88" strokeWidth="2" fill="none" />
              <path d="M-9 -50H9L11 -40H-11Z" fill={paint('gold')} />
              <circle r="43" fill={paint(tone)} stroke={paint('gold')} strokeWidth=".75" />
              <path
                d="M-39 -18Q0 5 39 -18M-39 18Q0 41 39 18"
                stroke="#fff2ba"
                opacity=".74"
                strokeDasharray="1 3"
                strokeWidth="1.8"
                fill="none"
              />
              <g transform="translate(0 7) scale(.88)" color={tone === 'honey' ? '#9c480f' : '#ffebaa'}>
                {i === 3 || i === 0 ? (
                  <Flake />
                ) : (
                  <path d={facets} fill={paint('gold')} transform="scale(1.9)" />
                )}
              </g>
              <ellipse cx="-10" cy="-27" rx="16" ry="6" transform="rotate(-20)" fill="#fff" opacity=".42" />
              <path d="M-38 11Q-24 48 16 35Q-27 51 -38 11" fill="#ffe7b1" opacity=".5" />
              <path
                d={sparkle}
                fill="white"
                transform="translate(-23 -24) scale(.76)"
                className="hm-twinkle"
                style={delay(i)}
              />
            </g>
          </g>
        </g>
      ))}
      <path d="M225 11V133" stroke="#ffd172" />
      <path d={facets} transform="translate(225 142) scale(1.35)" fill={paint('gold')} />
    </>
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
function Deepavali({ paint }) {
  return (
    <>
      <g transform="translate(150 100)">
        <g className="hm-sunwheel" stroke="#ffd578" strokeWidth=".9" fill="#e12241" fillOpacity=".09">
          {repeat(24, (i) => (
            <g key={i} transform={'rotate(' + 15 * i + ')'}>
              <path d="M0 -35Q-23 -69 0 -96Q23 -69 0 -35M0 -64L-5 -78L0 -89L5 -78Z" />
              <circle cy="-101" r="1.5" fill="#fff2b1" />
            </g>
          ))}
        </g>
      </g>
      {[
        [61, 109, 0.72],
        [239, 109, 0.72],
        [150, 127, 1.23],
      ].map(([x, y, s]) => (
        <g key={x} transform={'translate(' + x + ' ' + y + ') scale(' + s + ')'}>
          <Lamp paint={paint} />
        </g>
      ))}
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
function Ramadan({ paint }) {
  return (
    <>
      <g transform="translate(146 88)">
        <circle r="91" fill={paint('ember')} opacity=".38" />
        <path
          d="M15 -63C-77 -77 -91 57 -6 67C27 71 51 52 60 28C-9 72 -61 -32 15 -63Z"
          fill={paint('gold')}
          stroke="#ffe89b"
        />
        <path
          d="M-42 -37C-76 10 -41 73 14 58"
          fill="none"
          stroke="#fff2af"
          strokeWidth="2"
          strokeDasharray="1 5"
        />
        <path
          d={facets}
          transform="translate(22 -10) rotate(13) scale(1.82)"
          fill={paint('gold')}
          className="hm-twinkle"
        />
      </g>
      {[
        [41, 56, 0.78],
        [241, 75, 1],
        [286, 22, 0.5],
      ].map(([x, y, s], i) => (
        <g key={x} transform={'translate(' + x + ' 0)'}>
          <g className="hm-swing" style={delay(i)}>
            <circle cy="3" r="2.8" fill="#ffe6a9" />
            <path stroke="#ffe098" strokeWidth="1.6" strokeDasharray="3 2" d={'M0 0V' + y} />
            <g transform={'translate(0 ' + y + ') scale(' + s + ')'}>
              <Fanous paint={paint} />
            </g>
          </g>
        </g>
      ))}
    </>
  )
}

function Vesak({ paint }) {
  return [
    [65, 50, 0.78],
    [235, 37, 0.68],
    [150, 70, 1.03],
  ].map(([x, y, s], i) => (
    <g key={x} transform={'translate(' + x + ' 0)'}>
      <g className="hm-swing" style={delay(i)}>
        <path d={'M0 0V' + y} stroke="#ffe78a" />
        <g transform={'translate(0 ' + y + ') scale(' + s + ')'}>
          <circle r="76" fill={paint('ember')} className="hm-glow" />
          {repeat(9, (k) => (
            <path
              key={k}
              transform={'translate(' + (k - 4) * 6 + ' 24)'}
              d={'M-2 0V' + (83 - Math.abs(4 - k) * 9) + 'l2 -6 2 6V0Z'}
              fill={k % 2 ? '#f67529' : '#fff3ad'}
              className="hm-fringe"
              style={delay(k)}
            />
          ))}
          <path
            d="M-26 -38H26L44 -20V20L26 38H-26L-44 20V-20Z"
            fill={['#f75a41', '#f7b53e', '#ec7143'][i]}
            stroke="#fff5ad"
            strokeWidth="2"
          />
          <path
            d="M-26 -38L-20 -20H20L26 -38M-44 -20L-20 -20V20H-44M44 -20H20V20H44M-26 38L-20 20H20L26 38"
            stroke="#fff6bb"
            strokeWidth="2"
            fill="none"
          />
          <rect x="-19" y="-19" width="38" height="38" fill="#fff6b6" className="hm-glow" />
          <path d="M0 -20L20 0 0 20 -20 0Z" fill="#ffb947" />
          <path d={sparkle} fill="#fff" transform="scale(1.6)" />
        </g>
      </g>
    </g>
  ))
}

function Avurudu({ paint }) {
  return (
    <g transform="translate(150 92)">
      <g className="hm-sunwheel">
        {repeat(24, (i) => (
          <path
            key={i}
            d="M-6 -49Q-16 -61 5 -89Q-1 -65 6 -49Z"
            transform={'rotate(' + i * 15 + ')'}
            fill={i % 2 ? '#ed6917' : '#ffcb44'}
          />
        ))}
      </g>
      <circle r="50" fill={paint('honey')} stroke="#ffeea7" strokeWidth="3" />
      <circle r="43" fill="none" stroke="#fff9c9" strokeWidth="2" strokeDasharray="1 5" />
      <g stroke="#803312" strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M-28 -7Q-18 -16 -8 -7M28 -7Q18 -16 8 -7M0 -7L-3 6H2M-14 15Q0 26 14 15" />
      </g>
      {[-1, 1].map((side) => (
        <g key={side} transform={'translate(' + 78 * side + ' 24) rotate(' + side * 32 + ')'}>
          {repeat(5, (i) => (
            <ellipse
              key={i}
              transform={'rotate(' + i * 72 + ')'}
              cy="-15"
              ry="19"
              rx="9"
              fill={paint('copper')}
              stroke="#ffb93f"
            />
          ))}
          <circle r="6" fill="#fff29a" />
        </g>
      ))}
    </g>
  )
}
function Fireworks() {
  return [
    [55, 112, 0.65],
    [156, 80, 1.1],
    [246, 110, 0.7],
  ].map(([x, y, s], i) => (
    <g key={i} transform={'translate(' + x + ' ' + y + ') scale(' + s + ')'}>
      <g className="hm-burst" style={delay(i)}>
        {repeat(32, (n) => (
          <path
            key={n}
            transform={'rotate(' + n * 11.25 + ')'}
            d={n % 2 ? 'M0 -12V-39M0 -44V-47' : 'M0 -20V-60M0 -68V-73'}
            stroke={i === 1 ? '#ffe198' : '#ff9740'}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        ))}
      </g>
    </g>
  ))
}

export function Ornaments({ season }) {
  const prefix = 'hm' + useId().replace(/[^a-z0-9]/gi, '')
  const paint = (id) => 'url(#' + prefix + id + ')'
  const Scene = {
    christmas: Christmas,
    ramadan: Ramadan,
    eid: Ramadan,
    deepavali: Deepavali,
    newyear: Fireworks,
    vesak: Vesak,
    avurudu: Avurudu,
  }[season]
  if (!Scene) return null
  return (
    <svg viewBox="0 0 300 184" aria-hidden="true" focusable="false" className="hm-art">
      <Paint prefix={prefix} />
      <Scene paint={paint} />
      {[
        [17, 126],
        [84, 56],
        [265, 149],
        [211, 33],
        [79, 158],
        [235, 116],
        [285, 95],
        [152, 25],
      ].map(([x, y], i) => (
        <path
          key={i}
          d={sparkle}
          transform={'translate(' + x + ' ' + y + ') scale(' + (i % 3 === 0 ? 0.86 : 0.53) + ')'}
          fill="#fff7cc"
          className="hm-twinkle"
          style={delay(i)}
        />
      ))}
    </svg>
  )
}
