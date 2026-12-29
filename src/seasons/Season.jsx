import React, { useEffect, useState, useRef } from 'react'
import { Pause, Play, X, CloudRain } from 'lucide-react'
import { greetings, readPreview } from './calendar'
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

export function Scene({ season, placement, preview, exit, messages, language }) {
  const studio = placement === 'studio'
  const ref = useRef()
  const [visible, show] = useState(false)
  const [reduce, setReduce] = useState(true)
  const [paused, setPaused] = useState(() => {
    try {
      return !studio && localStorage.getItem(preference) === 'yes'
    } catch {
      return false
    }
  })
  const [visitorLang] = useState(() => {
    try {
      return { si: 1, ta: 2 }[localStorage.getItem('hmtp:lang')] || 0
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
    if (running) return startWeather(ref.current, season)
  }, [season, running])
  function toggle() {
    setPaused(!paused)
    if (studio) return
    try {
      localStorage.setItem(preference, paused ? 'no' : 'yes')
    } catch {}
  }
  const caption = (paused ? labels.play : labels.pause)[lang]
  return (
    <div className={'hm-season hm-' + placement} data-season={season} data-moving={running}>
      <canvas ref={ref} aria-hidden="true" />
      <div className="hm-keepsake">
        {season === 'rain' ? (
          <CloudRain className="hm-cloud" aria-hidden="true" />
        ) : (
          <Ornaments season={season} />
        )}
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
    const sync = () => setPreview(readPreview(location.search))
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
    history.replaceState(history.state, '', url)
    setPreview(null)
  }
  const season = preview || automatic?.theme
  return season ? (
    <Scene
      key={season}
      messages={preview ? undefined : automatic.messages}
      {...{ season, placement, preview, exit }}
    />
  ) : null
}
