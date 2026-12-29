import React from 'react'
import { delay, repeat, sparkle, facets, Flake } from './details'

export function Presents({ paint }) {
  return [
    [-58, 5, 0.74, 'jade'],
    [60, 7, 0.67, 'honey'],
    [1, 0, 1, 'ruby'],
  ].map(([x, y, s, color], i) => (
    <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="hm-bob" style={delay(i)}>
        <path d="M-39 -20H39V37H-39Z" fill={paint(color)} stroke="#ffdb96" strokeWidth="1.4" />
        <path d="M-42 -32H42V-15H-42Z" fill={paint(color)} stroke="#ffdb96" strokeWidth="2" />
        <path d="M-6 -31H6V37H-6Z" fill={paint('gold')} />
        <path
          d="M0 -32C-8 -68 -49 -39 0 -32C8 -68 49 -39 0 -32Z"
          fill="none"
          stroke={paint('gold')}
          strokeWidth="6"
        />
        <path d={sparkle} fill="#fff7d7" transform="translate(20 9)" className="hm-twinkle" />
      </g>
    </g>
  ))
}

function Fir({ paint, lit = false }) {
  return (
    <>
      <path d="M-8 -23H8V1H-8Z" fill="#8d4c29" />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${-18 - 34 * i}) scale(${1 - i * 0.2})`}>
          <path
            d="M0 -89Q-26 -34 -77 -4Q0 20 77 -4Q26 -34 0 -89Z"
            fill={lit ? paint('jade') : '#235071'}
            stroke="#7db4b4"
          />
          <path
            d="M-78 -4L-55 -21Q-47 -15 -34 -18T-7 -19T24 -12T57 -19L78 -4Q66 5 50 0Q32 10 12 4Q0 12 -22 5Q-48 11 -59 1Z"
            fill="#ecffff"
          />
          {lit && (
            <>
              <path d="M-55 -23Q0 8 55 -23" fill="none" stroke="#f6cc62" strokeWidth="2.5" />
              {repeat(7, (j) => (
                <g key={j} transform={`translate(${(j - 3) * 18} ${-7 - (j - 3) ** 2 * 1.8})`}>
                  <g className="hm-twinkle" style={delay(i + j * 0.35)}>
                    <circle r="18" fill={paint('ember')} />
                    <circle r="5" fill={j % 2 ? '#ff405b' : '#fff9ac'} stroke="#ffeb89" />
                  </g>
                </g>
              ))}
            </>
          )}
        </g>
      ))}
    </>
  )
}
export function Tree({ paint }) {
  return (
    <>
      <ellipse cx="150" cy="169" rx="115" ry="8" fill="#ceeaff" opacity=".66" />
      <g transform="translate(150 165)">
        <Fir paint={paint} lit />
      </g>
      <g transform="translate(150 24)">
        <circle r="40" fill={paint('ember')} className="hm-glow" />
        <path d={facets} transform="scale(1.6)" fill={paint('gold')} stroke="#fff3b8" />
        <path d={sparkle} fill="white" className="hm-twinkle" />
      </g>
      <g transform="translate(90 149) scale(.53)">
        <Presents paint={paint} />
      </g>
      <g transform="translate(211 153) scale(.43)">
        <Presents paint={paint} />
      </g>
    </>
  )
}
function Deer() {
  return (
    <>
      <path
        d="M-21 -5Q-9 3 9 -6L19 -23L18 -32L24 -27L34 -23L32 -19L25 -19L20 -1Q10 12 -15 7L-24 0Z"
        fill="#773524"
        stroke="#432030"
      />
      <path
        d="M24 -26Q12 -29 11 -43M16 -30L5 -35M14 -34L19 -41"
        fill="none"
        stroke="#713421"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g className="hm-stride" fill="none" stroke="#743325" strokeWidth="4" strokeLinecap="round">
        <path d="M-13 4L-28 17L-36 18M-9 5L-13 17L-22 20M13 3L28 9L37 8M9 5L19 17L30 19" />
      </g>
      <circle cx="34" cy="-23" r="3" fill="#ff474f" />
      <circle cx="25" cy="-24" r="1.6" fill="#fff5c5" stroke="none" />
    </>
  )
}
export function Sleigh({ paint }) {
  return (
    <>
      <circle cx="188" cy="69" r="78" fill={paint('ember')} opacity=".5" />
      <circle cx="188" cy="69" r="50" fill="#fff4c9" />
      <path d="M5 153Q82 119 162 148T298 144Q159 203 5 153" fill="#b5e6ff" />
      {[
        [34, 155, 0.34],
        [61, 160, 0.5],
        [108, 163, 0.24],
        [246, 158, 0.4],
        [268, 152, 0.63],
      ].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <Fir />
        </g>
      ))}
      <g className="hm-flight">
        <g
          transform="translate(135 87) rotate(-12)"
          stroke="#572945"
          strokeWidth="1.2"
          strokeLinejoin="round"
        >
          <path d="M-49 2Q10 37 54 -13" stroke="#9d4715" fill="none" strokeWidth="2.4" />
          <g transform="translate(51 -5)">
            <Deer />
          </g>
          <circle cx="-74" cy="-21" r="18" fill={paint('jade')} />
          <path d="M-49 -11L-55 -51L-29 -10" fill="#d21f38" stroke="#ffde97" strokeWidth="3" />
          <circle cx="-54" cy="-51" r="5" fill="#fff" />
          <path
            d="M-91 -23Q-75 2 -27 -8L-15 -16Q-10 21 -42 20H-83Z"
            fill={paint('ruby')}
            stroke={paint('gold')}
            strokeWidth="4"
          />
          <path
            d="M-75 19V28M-39 19V28M-92 28H-22Q3 28 -7 12"
            fill="none"
            stroke="#ffe391"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
      </g>
    </>
  )
}
export function Frost() {
  return [
    [52, 83, 1.85],
    [240, 112, 1.72],
    [220, 39, 0.85],
    [146, 93, 3.25],
  ].map(([x, y, s], i) => (
    <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="hm-ice" style={{ animationDirection: i % 2 ? 'normal' : 'reverse', ...delay(i) }}>
        <path
          d="M0 -24L21 -12V12L0 24L-21 12V-12Z"
          fill="#6dcfff"
          fillOpacity=".14"
          stroke="#9cddff"
          strokeWidth=".35"
        />
        <g color="#8fdcff" transform="translate(.45 .65)">
          <Flake />
        </g>
        <g color="#edfcff">
          <Flake />
        </g>
        <path d={sparkle} fill="white" className="hm-twinkle" />
      </g>
    </g>
  ))
}
export function Bells({ paint }) {
  return (
    <g transform="translate(150 46)">
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path
            d="M0 0Q35 -44 74 -13L32 13L67 65L45 57L39 78L0 8"
            fill={paint('ruby')}
            stroke="#ffbc60"
            strokeWidth="2"
          />
          <g transform="rotate(-27)">
            <g className="hm-chime">
              <path
                d="M-48 94C-19 66 -49 17 0 9C49 17 19 66 48 94Z"
                fill={paint('gold')}
                stroke="#ffefac"
                strokeWidth="2"
              />
              <ellipse cy="94" rx="49" ry="11" fill="#9b4c0b" stroke="#ffda71" strokeWidth="5" />
              <circle cy="99" r="11" fill={paint('honey')} />
              <path d="M-36 77Q0 61 36 77" stroke="#ab5620" strokeWidth="4" fill="none" />
              <path d={sparkle} fill="#fff" className="hm-twinkle" transform="translate(-13 45) scale(1.4)" />
            </g>
          </g>
          <path d="M4 0Q28 -15 83 -6L72 1L93 18L67 16L70 35Q37 8 4 0" fill={paint('jade')} stroke="#7ad68b" />
        </g>
      ))}
      {[-13, 12, 0].map((x) => (
        <circle key={x} cx={x} cy={x ? 0 : 15} r="13" fill={paint('ruby')} />
      ))}
    </g>
  )
}
