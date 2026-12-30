import { device } from '../services/storage/browser.js'
import React, { useEffect, useState, useRef } from 'react'
import { Pause, Play, X } from 'lucide-react'
import { greetings, previewEvent } from './calendar'
import { designFor } from './designs'
import { watchStorefront } from './storefront'
import { Ornaments } from './Ornaments'
import { startWeather } from './weather'
import './season.css'

const preference = 'hmtp:season-paused'
const labels = {
  pause: ['Pause seasonal animation', 'උත්සව සජීවීකරණ නවත්වන්න', 'பருவ அசைவூட்டத்தை இடைநிறுத்து'],
  play: ['Play seasonal animation', 'උත්සව සජීවීකරණ ක්‍රියාත්මක කරන්න', 'பருவ அசைவூட்டத்தை இயக்கு'],
  preview: ['Preview', 'පෙරදසුන', 'முன்னோட்டம்'],
  exit: ['Return to automatic theme', 'ස්වයංක්‍රීය තේමාවට යන්න', 'தானியங்கி கருப்பொருளுக்குத் திரும்பு'],
}

export function Scene({ season, design, placement, preview, exit, messages, language }) {
  const art = designFor(season, design)
  const studio = placement === 'studio'
  const ref = useRef()
  const [visible, show] = useState(false)
  const [reduce, setReduce] = useState(true)
  const [paused, setPaused] = useState(() => {
    try {
      return !studio && device.read(preference) === 'yes'
    } catch {
      return false
    }
  })
  const [visitorLang] = useState(() => {
    try {
      return { si: 1, ta: 2 }[device.read('hmtp:lang')] || 0
    } catch {
      return 0
    }
  })
  const lang = language ?? visitorLang
  const running = visible && !paused && !reduce
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    let onscreen = false
    const update = () => {
      setReduce(mq.matches)
      show(
        onscreen &&
          !document.hidden &&
          (!document.querySelector('dialog[open]') || !!ref.current?.closest('dialog[open]')),
      )
    }
    const io = new IntersectionObserver(([entry]) => {
      onscreen = entry.isIntersecting
      update()
    })
    io.observe(ref.current)
    // Limit rechecks to dialogs opening or being removed, even on a busy catalogue.
    const mo = new MutationObserver((changes) => {
      if (
        changes.some(
          (change) =>
            change.type === 'attributes' ||
            [...change.removedNodes].some((node) => node.nodeName === 'DIALOG'),
        )
      )
        update()
    })
    mo.observe(document.body, { attributes: true, attributeFilter: ['open'], childList: true, subtree: true })
    mq.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      mq.removeEventListener('change', update)
      io.disconnect()
      mo.disconnect()
    }
  }, [])
  useEffect(() => {
    if (running) return startWeather(ref.current, art.effect)
  }, [art.effect, running])
  function toggle() {
    setPaused(!paused)
    if (studio) return
    try {
      device.write(preference, paused ? 'no' : 'yes')
    } catch {}
  }
  const caption = (paused ? labels.play : labels.pause)[lang]
  return (
    <div
      className={'hm-season hm-' + placement}
      data-season={season}
      data-design={art.id}
      style={{ '--mist': art.color }}
      data-moving={running}
    >
      <canvas ref={ref} aria-hidden="true" />
      <div className="hm-keepsake">
        <Ornaments season={season} design={art.id} />
        <div className="hm-wish">
          <span>{messages?.[lang]?.trim() || greetings[season][lang]}</span>
          {!reduce && (
            <button type="button" title={caption} aria-label={caption} onClick={toggle}>
              {paused ? <Play /> : <Pause />}
            </button>
          )}
          {preview && (
            <button
              className="hm-preview"
              type="button"
              title={labels.exit[lang]}
              aria-label={labels.exit[lang]}
              onClick={exit}
            >
              {labels.preview[lang]}
              <X />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function Season({ placement = 'hero' }) {
  // Resolve after hydration, so generated pages never cache yesterday's event.
  const [automatic, setAutomatic] = useState(null)
  const [preview, setPreview] = useState(null)
  useEffect(() => {
    const sync = () => setPreview(previewEvent(location.search))
    sync()
    const stop = watchStorefront(setAutomatic)
    window.addEventListener('popstate', sync)
    return () => {
      stop()
      window.removeEventListener('popstate', sync)
    }
  }, [])
  function exit() {
    const url = new URL(location.href)
    url.searchParams.delete('previewSeason')
    url.searchParams.delete('previewDesign')
    history.replaceState(history.state, '', url)
    setPreview(null)
  }
  const event = preview || automatic
  return event ? (
    <Scene
      key={event.theme}
      season={event.theme}
      design={event.design}
      messages={event.messages}
      {...{ placement, preview, exit }}
    />
  ) : null
}
