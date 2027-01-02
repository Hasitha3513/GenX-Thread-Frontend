import { device } from './services/storage/browser.js'
import { useCopy } from './PublicLanguage'
import React, { useState, useEffect, useRef } from 'react'
import { ArrowUpRight, ArrowRight, ArrowLeft, ArrowDown, Film, Mouse, Pause, Play } from 'lucide-react'
import { machines } from './catalogue'
import { Reel } from './Films'
import { Season } from './seasons/Season'
import { films, nextIndex, thumbnailPath } from './filmLibrary'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export function useClock(ref, count, period) {
  const [index, set] = useState(0),
    [paused, pause] = useState(false),
    [visible, show] = useState(false)
  const elapsed = useRef(0)
  function pick(n) {
    elapsed.current = 0
    set((count + n) % count)
    ref.current?.style.setProperty('--pct', '0')
  }
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const pref = () => pause(mq.matches || device.read('hmtp:lite') === 'yes')
    pref()
    let seen = false
    function check() {
      show(seen && !document.hidden && !document.querySelector('dialog[open]'))
    }
    const io = new IntersectionObserver(
      ([e]) => {
        seen = e.isIntersecting && e.intersectionRatio > 0.04
        check()
      },
      { rootMargin: '-85px 0px 0px', threshold: [0, 0.04] },
    )
    io.observe(ref.current)
    const mo = new MutationObserver(check)
    mo.observe(document.getElementById('root'), { childList: true })
    document.addEventListener('visibilitychange', check)
    mq.addEventListener('change', pref)
    return () => {
      io.disconnect()
      mo.disconnect()
      document.removeEventListener('visibilitychange', check)
      mq.removeEventListener('change', pref)
    }
  }, [])
  useEffect(() => {
    if (paused || !visible) return
    let last = performance.now(),
      id
    function advance(now) {
      const film = ref.current.querySelector('.vista.front video')
      // Use the media clock once playback starts. The timer still advances
      // for the quarry animation or a browser that disallows autoplay.
      const duration = film?.duration > 0 && Number.isFinite(film.duration) ? film.duration * 1000 : period
      if (film?.ended) elapsed.current = duration
      else if (film && !film.paused && film.readyState >= 2) elapsed.current = film.currentTime * 1000
      else elapsed.current += Math.max(0, Math.min(100, now - last))
      last = now
      if (elapsed.current >= duration) {
        elapsed.current = 0
        set(nextIndex(index, count))
      }
      ref.current.style.setProperty('--pct', elapsed.current / duration)
      id = requestAnimationFrame(advance)
    }
    id = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(id)
  }, [paused, visible, count, period, index])
  return { index, paused, pick, pause, playing: visible && !paused }
}
export function PlayButton({ paused, pause, name, label }) {
  return (
    <button
      type="button"
      className="play-toggle"
      aria-label={label || (paused ? 'Play ' : 'Pause ') + name}
      onClick={() => pause(!paused)}
    >
      {paused ? <Play /> : <Pause />}
    </button>
  )
}
export function Hero({ shop, open }) {
  const ref = useRef(),
    touch = useRef()
  const { index, paused, pause, pick, playing } = useClock(ref, films.length, 8500)
  const current = films[index]
  const { word, film: filmCopy } = useCopy(),
    translated = filmCopy(current.id)
  const {
    tag,
    title: [a, b],
    text: desc,
    cta,
    machine,
    type,
  } = current
  const strip = useRef()
  useEffect(() => {
    const row = strip.current
    const tile = row.children[index]
    if (row.scrollWidth <= row.clientWidth) return
    row.scrollTo({
      left: tile.offsetLeft - (row.clientWidth - tile.offsetWidth) / 2,
      behavior: reduced() ? 'instant' : 'smooth',
    })
  }, [index])
  function enquire() {
    if (type) open('request', { type })
    else shop(machine == null ? {} : { category: machines[machine] })
  }
  const change = (d) => pick(index + d)
  function pan(e) {
    if (e.pointerType !== 'mouse' || !playing || reduced()) return
    const rect = ref.current.getBoundingClientRect()
    ref.current.style.setProperty('--dx', ((e.clientX - rect.x) / rect.width - 0.5) * -18 + 'px')
    ref.current.style.setProperty('--dy', ((e.clientY - rect.y) / rect.height - 0.5) * -14 + 'px')
  }
  return (
    <div className="cinema-frame">
      <section
        ref={ref}
        className={'cinema ' + (playing ? 'playing' : '')}
        aria-roledescription={word('carousel')}
        aria-label={word('Tyre highlights')}
        onFocus={(e) => {
          if (e.target.matches(':focus-visible')) pause(true)
        }}
        onPointerMove={pan}
        onTouchStart={(e) => {
          touch.current = null
          if (e.target.closest('.film-strip')) return
          const t = e.touches[0]
          touch.current = [t.clientX, t.clientY]
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0],
            s = touch.current
          if (s && Math.abs(t.clientY - s[1]) < 45 && Math.abs(t.clientX - s[0]) > 60)
            change(t.clientX < s[0] ? 1 : -1)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            const step = e.key === 'ArrowRight' ? 1 : -1
            const tiles = Array.from(strip.current.children)
            const focused = tiles.indexOf(e.target)
            if (focused < 0) return change(step)
            const next = (focused + step + tiles.length) % tiles.length
            tiles[next].focus()
            pick(next)
          }
        }}
      >
        <div className="panorama" aria-hidden="true">
          {films.map(({ id }, i) => (
            <div className={'vista v' + id + (i === index ? ' front' : '')} key={id}>
              <Reel n={id} playing={playing} active={index === i} />
            </div>
          ))}
        </div>
        <div className="wrap cinema-inner">
          <div className="billboard" aria-live={paused ? 'polite' : 'off'}>
            <div key={index} className="headline">
              <h1 className="hero-heading">
                <span className="kicker">
                  <i className="slant" />
                  {tag}
                </span>
                <span className="film-title">
                  <span>
                    <b>{translated?.a || a}</b>
                  </span>{' '}
                  <span>
                    <em>{translated?.b || b}</em>
                  </span>
                </span>
              </h1>
              <p>{translated?.desc || desc}</p>
            </div>
            <div className="actions">
              {current.id === 0 ? (
                <a className="btn primary" href="/tyres/">
                  {translated ? word(current.id === 0 ? 'Browse tyres' : 'Ask about tyres') : cta}
                </a>
              ) : (
                <button className="btn primary" onClick={enquire}>
                  {translated ? word(current.id === 0 ? 'Browse tyres' : 'Ask about tyres') : cta}
                  <ArrowUpRight />
                </button>
              )}
              <button className="btn outline" onClick={() => open('film', index)}>
                <Film />
                {word('Watch film')}
              </button>
            </div>
          </div>
          <div className="show-nav">
            <div className="transport">
              <button onClick={() => change(-1)} aria-label={word('Previous slide')}>
                <ArrowLeft />
              </button>
              <button onClick={() => change(1)} aria-label={word('Next slide')}>
                <ArrowRight />
              </button>
              <span>{String(index + 1).padStart(2, '0')}</span>
              <i />
              <small>{films.length}</small>
            </div>
            <a className="down" href="#world">
              <Mouse />
              {word('Explore the range')}
              <ArrowDown />
            </a>
            <div className="deck">
              <div className="film-strip" ref={strip} role="group" aria-label={word('All tyre films')}>
                {films.map((film, i) => (
                  <button
                    className={'tile v' + film.id}
                    key={film.id}
                    aria-label={word('Show {name}').replace('{name}', filmCopy(film.id)?.a || film.tag) + ' · ' + film.name}
                    aria-pressed={current === film}
                    onClick={() => {
                      if (current !== film) pick(i)
                    }}
                  >
                    <i style={{ backgroundImage: 'url(' + thumbnailPath(film.id) + ')' }} />
                    <span>{film.name}</span>
                    <b />
                  </button>
                ))}
              </div>
              <PlayButton
                {...{ paused, pause }}
                label={word(paused ? 'Play slideshow' : 'Pause slideshow')}
              />
            </div>
          </div>
        </div>
        <Season />
      </section>
    </div>
  )
}
