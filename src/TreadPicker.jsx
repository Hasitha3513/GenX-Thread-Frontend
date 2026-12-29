import React, { useState, useId, useEffect } from 'react'
import { Check, ArrowUpRight, Sun, Snowflake, CloudSun, CloudRain, Layers, ChevronRight } from 'lucide-react'
import { patterns, treads, seasons, featureTitles, groupPath, visibleGroup } from './tyreProfile.js'
import { catalogue, groupPatterns, storeNumber } from './catalogue.js'
import './tread-picker.css'

// Original cross sections. Raised tread blocks sit over a recessed rubber base.
export function TreadIcon({ type }) {
  const id = useId().replace(/:/g, '')
  const repeat = (n, draw) => Array.from({ length: n }, (_, i) => <g key={i}>{draw(i)}</g>)
  let blocks
  if (type === 'Rib')
    blocks = repeat(5, (i) => <rect x={3 + i * 14} width="11.5" y="-3" height="100" rx="1" />)
  if (type === 'Lug')
    blocks = repeat(6, (i) => (
      <g transform={'translate(0 ' + (18 * i - 8) + ')'}>
        <path d="M0 0H23L38 8V20L22 12H0Z" />
        <path d="M74 8H51L39 14V25L52 20H74Z" />
      </g>
    ))
  if (type === 'Rib-Lug')
    blocks = (
      <>
        {repeat(3, (i) => (
          <rect x={19 + i * 13} y="-2" width="10" height="100" />
        ))}
        {repeat(7, (i) => (
          <g transform={'translate(0 ' + (16 * i - 9) + ')'}>
            <path d="M0 0L16 5V17L0 12Z" />
            <path d="M74 12L58 17V5L74 0Z" />
          </g>
        ))}
      </>
    )
  if (type === 'Block')
    blocks = repeat(5, (i) => (
      <g transform={'translate(' + (3 + i * 14) + ' ' + ((i % 2) * 9 - 12) + ')'}>
        {repeat(7, (j) => (
          <path transform={'translate(0 ' + j * 17 + ')'} d="M0 1L10 0L11 12L1 14Z" />
        ))}
      </g>
    ))
  if (type === 'Chevron')
    blocks = repeat(6, (i) => (
      <path transform={'translate(0 ' + (22 * i - 20) + ')'} d="M0 19L37 0L74 19V33L37 13L0 33Z" />
    ))
  if (type === 'Rock')
    blocks = repeat(5, (i) => (
      <g transform={'translate(0 ' + (23 * i - 10) + ')'}>
        <path d="M0 0H17L22 6H52L57 0H74V17H58L54 24H20L16 17H0Z" />
      </g>
    ))
  if (type === 'Smooth') blocks = <rect x="3" width="68" y="-5" height="110" />
  return (
    <svg viewBox="0 0 74 94" className="tread-icon" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id + 'rubber'}>
          <stop stopColor="#17191e" />
          <stop offset=".1" stopColor="#50555d" />
          <stop offset=".35" stopColor="#363a41" />
          <stop offset=".79" stopColor="#26292e" />
          <stop offset="1" stopColor="#101113" />
        </linearGradient>
        <clipPath id={id + 'clip'}>
          <rect width="74" height="94" rx="9" />
        </clipPath>
      </defs>
      <g clipPath={'url(#' + id + 'clip)'}>
        <rect width="74" height="94" fill="#090a0d" />
        <g
          stroke="#737883"
          strokeOpacity=".58"
          strokeWidth=".7"
          strokeLinejoin="round"
          fill={'url(#' + id + 'rubber)'}
        >
          {blocks}
        </g>
      </g>
    </svg>
  )
}
const guides = {
  Summer: [Sun, 'BluEarth-Es ES32', 'https://www.yokohama.eu/tyres/bluearth-es-es32/'],
  'All-season': [CloudSun, 'GEOLANDAR CV G058', 'https://www.yokohamatire.com/tires/geolandar-cv-g058'],
  'All-weather': [CloudRain, 'GEOLANDAR CV 4S', 'https://www.yokohamatire.com/tires/geolandar-cv-4s'],
  Winter: [Snowflake, 'iceGUARD iG53', 'https://www.yokohamatire.com/tires/iceguard-ig53'],
}
export function TreadPicker({ filters, set, rows, word, shop = false }) {
  const [tab, change] = useState(filters.season && !filters.tread ? 'season' : 'tread')
  useEffect(() => {
    if (filters.season && !filters.tread) change('season')
    if (filters.tread && !filters.season) change('tread')
  }, [filters.season, filters.tread])
  const season = tab === 'season',
    choices = season ? seasons : treads,
    selected = choices.includes(filters[tab]) ? filters[tab] : '',
    guide = season && selected ? guides[selected] : null
  const actions = [
    ['tread', 'Tread patterns', Layers],
    ['season', 'Seasonal tyres', CloudSun],
  ]
  const matching = rows.filter(
    (x) =>
      !filters[season ? 'tread' : 'season'] ||
      x[season ? 'tread' : 'season'] === filters[season ? 'tread' : 'season'],
  )
  const count = (value) => groupPatterns(matching.filter((x) => !value || x[tab] === value)).length
  const pick = (v) => set({ ...filters, [tab]: selected === v ? '' : v })
  return (
    <section className="tread-studio" aria-label={word('Browse tyres')}>
      <div className="tread-nav">
        <div>
          {actions.map(([k, title, Icon]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => change(k)}>
              <Icon size={17} />
              {word(title)}
              {filters[k] && <b>1</b>}
            </button>
          ))}
        </div>
        {(filters.tread || filters.season) && (
          <button className="tread-clear" onClick={() => set({ ...filters, tread: '', season: '' })}>
            {word('Reset selection')}
          </button>
        )}
      </div>
      <div className={'tread-choices' + (season ? ' seasons' : '')}>
        {choices.map((v) => {
          const Icon = guides[v]?.[0],
            n = count(v)
          return (
            <button
              className="tread-option"
              type="button"
              aria-pressed={selected === v}
              key={v}
              onClick={() => pick(v)}
            >
              {season ? <Icon className="season-picto" /> : <TreadIcon type={v} />}
              <span>
                <strong>{word(v)}</strong>
                {season && <small>{guides[v][1]}</small>}
                <small>{n ? n + ' ' + word(n === 1 ? 'model' : 'Models') : word('Ask HMTP')}</small>
              </span>
              {selected === v && <Check className="tread-check" size={14} />}
            </button>
          )
        })}
      </div>
      {season && !selected && (
        <div className="season-example-hint">
          {word('Manufacturer example')} · Yokohama ·{' '}
          {word('Confirm the exact size and fitment before ordering.')}
        </div>
      )}
      {selected && (
        <div className="tread-guide" aria-live="polite">
          <div>
            <strong>{word(selected)}</strong>
            <span>
              {guide ? word('Manufacturer example') + ' · Yokohama ' + guide[1] : word(patterns[selected])}
            </span>
            {guide && (
              <a href={guide[2]} target="_blank" rel="noreferrer">
                {word('View specifications')} <ArrowUpRight size={14} />
              </a>
            )}
          </div>
          {!count(selected) ? (
            <div>
              <span>{word('No matches in this selection.')}</span>
              {shop && (
                <a href={'/tyres/?' + new URLSearchParams({ [tab]: selected })}>
                  {word('Tyre catalogue')} <ChevronRight size={14} />
                </a>
              )}
              <a
                href={
                  'https://wa.me/' +
                  storeNumber +
                  '?text=' +
                  encodeURIComponent(
                    'Hello HMTP, please confirm availability and price for ' +
                      [filters.tread, filters.season, filters.category, filters.size, filters.brand]
                        .filter(Boolean)
                        .join(' · ') +
                      ' tyres.',
                  )
                }
                target="_blank"
                rel="noreferrer"
              >
                {word('Ask HMTP')} <ArrowUpRight size={14} />
              </a>
            </div>
          ) : (
            <small>{word('Confirm the exact size and fitment before ordering.')}</small>
          )}
        </div>
      )}
    </section>
  )
}
export function TyreSpecs({ p, word = (x) => x }) {
  return (
    <section className="tyre-specs">
      {treads.includes(p.tread) && (
        <div className="tread-example">
          <TreadIcon type={p.tread} />
          <div>
            <strong>{p.tread}</strong>
            <small>{word(patterns[p.tread])}</small>
            <small>{word('Illustration only')}</small>
          </div>
        </div>
      )}
      <dl>
        {Object.entries(featureTitles)
          .filter(([k]) => k !== 'features' && !(k === 'tread' && treads.includes(p.tread)) && p[k])
          .map(([k, title]) => (
            <div key={k}>
              <dt>{word(title)}</dt>
              <dd>{word(String(p[k]))}</dd>
            </div>
          ))}
      </dl>
      {p.features && <p>{p.features}</p>}
    </section>
  )
}
export function useBranchCatalogue() {
  const [data, set] = useState(catalogue)
  useEffect(() => {
    function update() {
      try {
        const root = JSON.parse(localStorage.getItem('hmtp:commerce:1')),
          branch = sessionStorage.getItem('hmtp:branch')
        const db = branch && branch !== 'HQ' ? root?.branches?.find((x) => x.branchId === branch) : root
        if (!db?.products) return set(catalogue)
        const live = new Map(db.products.map((p) => [p.id, p]))
        set(
          catalogue.flatMap((x) => {
            const p = live.get(x.id)
            if (!p) return visibleGroup(db, x) ? [{ ...x, groupLabel: groupPath(db, x) }] : []
            if (!p.active || !visibleGroup(db, p)) return []
            return [
              {
                ...x,
                category: p.category,
                ...Object.fromEntries(
                  Object.keys(featureTitles)
                    .filter((k) => p[k] != null)
                    .map((k) => [k, p[k]]),
                ),
                groupLabel: groupPath(db, p),
              },
            ]
          }),
        )
      } catch {
        set(catalogue)
      }
    }
    update()
    window.addEventListener('storage', update)
    return () => window.removeEventListener('storage', update)
  }, [])
  return data
}

export function TyreBits({ p, word = (x) => x }) {
  if (!p.tread && !p.season) return null
  return (
    <div className="tyre-bits">
      {p.tread && (
        <span>
          {treads.includes(p.tread) && <TreadIcon type={p.tread} />}
          {word(p.tread)}
        </span>
      )}
      {p.season && <span>{word(p.season)}</span>}
    </div>
  )
}
