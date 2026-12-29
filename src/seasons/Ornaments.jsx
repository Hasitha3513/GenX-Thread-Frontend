import React, { useId } from 'react'
import { CloudRain } from 'lucide-react'
import { repeat, sparkle, facets, delay, Paint, Flake, Lamp, Fanous } from './details'
import { otherArtwork } from './DesignArt'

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

export function Ornaments({ season, design = 'classic' }) {
  const prefix = 'hm' + useId().replace(/[^a-z0-9]/gi, '')
  const paint = (id) => 'url(#' + prefix + id + ')'
  if (season === 'rain' && design === 'classic') return <CloudRain className="hm-cloud" aria-hidden="true" />
  const Scene =
    otherArtwork[design] ||
    {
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
