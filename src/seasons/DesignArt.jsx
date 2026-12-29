import React from 'react'
import { delay, repeat, sparkle, facets, Lamp, Fanous } from './details'
import { Tree, Sleigh, Frost, Bells, Presents } from './Winter'

function Clock({ paint }) {
  return (
    <g transform="translate(150 93)">
      <circle r="82" fill={paint('gold')} stroke="#fff2c1" strokeWidth="2" />
      <circle r="73" fill="#171843" />
      {repeat(12, (i) => (
        <path
          key={i}
          transform={`rotate(${30 * i})`}
          d="M0 -66V-58"
          stroke="#ffdd8b"
          strokeWidth="4"
          strokeLinecap="round"
        />
      ))}
      <path d="M0 0V-48M0 0L-25 -26" stroke={paint('gold')} strokeWidth="6" strokeLinecap="round" />
      <g className="hm-tick">
        <path d="M0 13V-60" stroke="#ff816c" strokeWidth="2.4" />
      </g>
      <circle r="6" fill="white" />
      {[-105, 105].map((x) => (
        <g key={x} transform={`translate(${x} 0) scale(2)`}>
          <path d={facets} fill={paint('gold')} className="hm-twinkle" />
        </g>
      ))}
    </g>
  )
}
function Balloons({ paint }) {
  return [
    [56, 80, 0.73, 'ruby'],
    [237, 76, 0.75, 'jade'],
    [105, 59, 0.96, 'jade'],
    [180, 57, 1, 'ruby'],
    [144, 85, 1, 'honey'],
  ].map(([x, y, s, c], i) => (
    <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="hm-bob" style={delay(i)}>
        <path d="M0 48Q-16 66 0 78T0 111" fill="none" stroke="#ffecb5" strokeWidth="1.6" />
        <path d="M0 43C-46 12 -49 -43 0 -43C49 -43 46 12 0 43L6 51H-6Z" fill={paint(c)} stroke="#ffd670" />
        <path
          d={sparkle}
          transform="translate(-14 -18)"
          fill="white"
          className="hm-twinkle"
          style={delay(i)}
        />
      </g>
    </g>
  ))
}
function Skyline({ paint }) {
  return (
    <>
      <g className="hm-bob">
        <path d="M145 8A24 24 0 1 0 174 35A21 21 0 0 1 145 8" fill={paint('gold')} />
        <path d={facets} className="hm-twinkle" transform="translate(160 21) scale(.75)" fill="#fff0bc" />
      </g>
      {[
        [42, 70, 0.71],
        [258, 70, 0.71],
        [86, 33, 0.94],
        [214, 33, 0.94],
      ].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <path d="M0 0L-12 42H12Z" fill={paint('gold')} />
          <path d="M-9 42H9V137H-9Z" fill="#143856" stroke="#eebd6d" strokeWidth="2" />
          <path d="M-15 46H15M-15 62H15M0 75V85" stroke="#ffe691" strokeWidth="5" />
        </g>
      ))}
      <path d="M16 164H284M32 161V139H268V161" stroke={paint('gold')} strokeWidth="6" fill="#143856" />
      <path d="M107 126C89 94 146 83 150 69C154 83 211 94 193 126Z" fill={paint('gold')} />
      <path d="M102 126H198V164H102Z" stroke="#ffd17b" strokeWidth="3" fill="#112042" />
      {repeat(5, (i) => (
        <path
          key={i}
          transform={`translate(${116 + 17 * i} 161)`}
          d="M-5 0V-20L0 -26L5 -20V0Z"
          fill={paint('fire')}
          className="hm-glow"
          style={delay(i)}
        />
      ))}
    </>
  )
}

function Lanterns({ paint }) {
  return [
    [43, 45, 0.75],
    [92, 27, 0.85],
    [208, 27, 0.85],
    [257, 45, 0.75],
    [150, 57, 1.48],
  ].map(([x, y, s], i) => (
    <g key={i} transform={`translate(${x} 0)`}>
      <g className="hm-swing" style={delay(i)}>
        <path d={`M0 0V${y}`} stroke="#ffd679" strokeWidth="2" strokeDasharray="5 3" />
        <g transform={`translate(0 ${y}) scale(${s})`}>
          <Fanous paint={paint} />
        </g>
      </g>
    </g>
  ))
}
function Gifts({ paint }) {
  return (
    <>
      <g transform="translate(155 47) rotate(-12)">
        <path d="M-10 -37A37 37 0 1 0 37 10A33 33 0 0 1 -10 -37" fill={paint('gold')} />
        <path d={facets} fill="#fff4c3" className="hm-twinkle" transform="translate(11 -11)" />
      </g>
      <g transform="translate(150 122) scale(1.26)">
        <Presents paint={paint} />
      </g>
    </>
  )
}
function Mosaic({ paint }) {
  return [
    [55, 95, 0.51],
    [245, 95, 0.51],
    [150, 93, 1],
  ].map(([x, y, s], i) => (
    <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="hm-sunwheel" style={{ animationDirection: i === 2 ? 'normal' : 'reverse' }}>
        {repeat(8, (j) => (
          <g key={j} transform={`rotate(${45 * j})`}>
            <path
              d="M0 -83L28 -41L0 -19L-28 -41Z"
              fill={j % 2 ? '#0c4161' : '#036758'}
              stroke={paint('gold')}
              strokeWidth="3.7"
            />
            <path d="M0 -68L9 -47L0 -32L-9 -47Z" fill={paint('gold')} className="hm-glow" style={delay(j)} />
          </g>
        ))}
      </g>
      <path d={sparkle} fill="#fff9cd" transform="scale(2.4)" className="hm-twinkle" />
    </g>
  ))
}
function Rangoli({ paint }) {
  return (
    <g transform="translate(150 92)">
      <g className="hm-ice">
        {repeat(16, (i) => (
          <g key={i} transform={`rotate(${22.5 * i})`}>
            <path
              d="M0 -88Q38 -48 0 -26Q-38 -48 0 -88Z"
              fill={i % 2 ? '#e7287e' : '#0b8d9c'}
              stroke="#ffdd64"
              strokeWidth="2"
            />
            <path d="M0 -76Q15 -46 0 -42Q-15 -46 0 -76" fill={i % 2 ? '#ff9d27' : '#77eee8'} />
            <circle cy="-63" r="3.5" fill="white" />
          </g>
        ))}
      </g>
      <circle r="42" fill="#850438" stroke="#fff294" strokeWidth="3" />
      <g transform="translate(0 12) scale(.63)">
        <Lamp paint={paint} />
      </g>
    </g>
  )
}
function Diya({ paint }) {
  return (
    <>
      {[57, 243].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <g className="hm-swing">
            <path d="M0 0L-33 75H33Z" stroke={paint('gold')} strokeWidth="2" fill="none" />
            <g transform="translate(0 72) scale(.66)">
              <Lamp paint={paint} />
            </g>
          </g>
        </g>
      ))}
      <g transform="translate(150 119) scale(1.52)">
        <Lamp paint={paint} />
      </g>
    </>
  )
}
function Lotus({ paint }) {
  return (
    <g transform="translate(150 124)">
      {[1, 2, 3].map((i) => (
        <g key={i} transform={`translate(0 ${i * 10})`}>
          <ellipse
            rx={78 + i * 14}
            ry={4 + i}
            fill="none"
            stroke="#84f6ff"
            strokeWidth="1.8"
            className="hm-ripple"
            style={delay(i)}
          />
        </g>
      ))}
      <g className="hm-bob">
        <circle r="99" cy="-45" fill={paint('ember')} opacity=".65" />
        {[70, -70, 45, -45, 22, -22, 0].map((a, i) => (
          <g key={i} transform={`rotate(${a})`}>
            <g className="hm-petal" style={delay(i)}>
              <path
                d="M0 0 Q-58 -47 0 -107 Q58 -47 0 0"
                fill={i < 4 ? '#fa6391' : '#ffbbcb'}
                stroke="#fff2c4"
                strokeWidth="2"
              />
              <path d="M0 -8Q-24 -43 0 -88Q24 -43 0 -8" fill="#fff1e2" className="hm-glow" style={delay(i)} />
            </g>
          </g>
        ))}
        <ellipse rx="34" ry="9" fill={paint('gold')} />
      </g>
    </g>
  )
}
function Sky({ paint }) {
  return [
    [47, 54, 0.48],
    [240, 98, 0.84],
    [108, 100, 1.11],
    [188, 50, 0.56],
    [65, 141, 0.38],
    [173, 129, 0.49],
    [263, 39, 0.32],
  ].map(([x, y, s], i) => (
    <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="hm-rise" style={delay(i)}>
        <circle r="80" fill={paint('ember')} />
        <path
          d="M-36 -28Q0 -61 36 -28Q38 11 20 41H-20Q-38 11 -36 -28"
          fill={paint('fire')}
          stroke="#ffac57"
          strokeWidth="3"
        />
        <ellipse cy="41" rx="19" ry="5" fill="#fff9af" className="hm-glow" />
        <path
          d="M-36 -28Q0 -39 36 -28M-18 -35L-12 35M18 -35L12 35"
          fill="none"
          stroke="#c7490d"
          opacity=".54"
        />
      </g>
    </g>
  ))
}

function Blooms({ paint }) {
  return [0, 1, 2, 3, 4].map((i) => (
    <g key={i} transform={`rotate(${i * 72})`}>
      <path d="M0 1 Q-16 -15 0 -26 Q16 -15 0 1" fill={paint('ruby')} stroke="#ffc367" strokeWidth=".9" />
      <circle cy="-3" r="3" fill="#fff398" />
    </g>
  ))
}
function Koha({ paint }) {
  return (
    <>
      <circle cx="139" cy="83" r="72" fill={paint('honey')} className="hm-glow" />
      <path
        d="M14 115Q143 151 291 95M30 57Q58 113 76 126"
        stroke="#643627"
        strokeWidth="8"
        strokeLinecap="round"
        fill="none"
      />
      {[
        [60, 111, 1.3],
        [90, 132, 0.8],
        [32, 65, 0.85],
        [253, 101, 1.1],
        [219, 125, 0.75],
      ].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <g className="hm-petal" style={delay(i)}>
            <Blooms paint={paint} />
          </g>
        </g>
      ))}
      <path d="M140 105L146 130M157 103L164 129" stroke="#351d20" strokeWidth="5" />
      <path d="M147 97L82 162L105 166L171 92Z" fill="#111725" stroke="#667794" strokeWidth="2" />
      <path
        d="M113 108Q128 90 148 61Q168 46 186 69Q177 137 113 108"
        fill="#141628"
        stroke="#141628"
        strokeWidth="3"
      />
      <path d="M110 111Q144 60 167 78Q154 111 110 111" fill="#30354b" />
      <g transform="translate(168 66)">
        <g className="hm-sing">
          <path d="M13 -20L46 -11L11 -6" fill="#fff2ab" stroke="#682504" strokeWidth="1.5" />
          <circle cy="-9" r="22" fill="#16182b" />
          <circle cx="8" cy="-14" r="5" fill="#fa4d26" />
          <circle cx="8" cy="-14" r="2" />
        </g>
      </g>
    </>
  )
}
function OilLamp({ paint }) {
  return (
    <>
      <path
        d="M92 167L122 150L142 126Q122 113 144 100L144 81H156V100Q178 113 158 126L178 150L208 167Z"
        fill={paint('gold')}
      />
      <path d="M105 157H195M127 136H173" stroke="#ffe790" strokeWidth="4" />
      <path d="M81 69Q150 130 219 69Z" fill={paint('gold')} stroke="#ffeeab" strokeWidth="2" />
      <ellipse cx="150" cy="69" rx="68" ry="8" fill="#d48c1b" stroke="#fff7b2" strokeWidth="3" />
      {[99, 150, 201].map((x, i) => (
        <g key={x} transform={`translate(${x} 73) scale(${i === 1 ? 1 : 0.72})`}>
          <g className="hm-flame" style={delay(i)}>
            <circle cy="-24" r="60" fill={paint('ember')} />
            <path d="M0 -65C4 -37 -29 -19 0 -5C28 -16 8 -45 0 -65" fill={paint('fire')} />
          </g>
        </g>
      ))}
      {[68, 231].map((x) => (
        <g key={x} transform={`translate(${x} 144)`}>
          <Blooms paint={paint} />
        </g>
      ))}
    </>
  )
}

function Cloud({ storm = false }) {
  return (
    <g className="hm-bob">
      <path
        d="M-58 18C-86 18 -87 -23 -54 -23C-51 -57 -5 -60 6 -36C31 -52 53 -38 52 -17C90 -19 89 18 65 18Z"
        fill={storm ? '#7995c7' : '#e7fcff'}
        stroke="#c4edff"
        strokeWidth="2.7"
      />
      <path
        d="M-75 4Q-47 17 -26 -2Q8 15 24 -5Q39 10 79 1Q79 18 60 18H-59Z"
        fill={storm ? '#445483' : '#92ccf0'}
      />
    </g>
  )
}
function Rainbow({ paint }) {
  return (
    <>
      <g transform="translate(202 51)">
        <g className="hm-ice">
          {repeat(12, (i) => (
            <path
              key={i}
              d="M0 -36V-46"
              stroke="#ffde73"
              strokeLinecap="round"
              strokeWidth="4"
              transform={`rotate(${i * 30})`}
            />
          ))}
        </g>
        <circle r="29" fill={paint('honey')} />
      </g>
      {['#ff6773', '#ff9032', '#ffda53', '#78e6a2', '#6bbfff', '#bd91ff'].map((color, i) => {
        const r = 99 - 8 * i
        return (
          <path
            key={i}
            d={`M${150 - r} 141a${r} ${r} 0 0 1 ${r * 2} 0`}
            stroke={color}
            strokeWidth="8.5"
            fill="none"
            className="hm-glow"
            style={delay(i)}
          />
        )
      })}
      {[68, 232].map((x) => (
        <g key={x} transform={`translate(${x} 143) scale(.8)`}>
          <Cloud />
        </g>
      ))}
    </>
  )
}
function Storm() {
  return (
    <>
      <g transform="translate(110 78)">
        <Cloud storm />
      </g>
      <g transform="translate(191 92) scale(1.2)">
        <Cloud storm />
      </g>
      <path
        d="M154 69L105 129H147L126 177L198 104H160L193 69Z"
        fill="#ffe35c"
        stroke="#fff9df"
        strokeWidth="3"
        className="hm-glow"
      />
      {[51, 82, 194, 220, 251].map((x, i) => (
        <g key={i} transform={`translate(${x} 125)`}>
          <path
            d="M0 0L-8 18"
            stroke="#d7fcff"
            strokeWidth="5"
            strokeLinecap="round"
            className="hm-drip"
            style={delay(i)}
          />
        </g>
      ))}
    </>
  )
}

export const otherArtwork = {
  tree: Tree,
  sleigh: Sleigh,
  bells: Bells,
  frost: Frost,
  clock: Clock,
  balloons: Balloons,
  skyline: Skyline,
  fanous: Lanterns,
  gifts: Gifts,
  mosaic: Mosaic,
  rangoli: Rangoli,
  diya: Diya,
  lotus: Lotus,
  sky: Sky,
  koha: Koha,
  lamp: OilLamp,
  rainbow: Rainbow,
  storm: Storm,
}
