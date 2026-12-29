import { useState, useEffect, useRef } from 'react'
import { vehicles, clamp, pose, stopped, launch, rest } from './fitSequence'
import { rigs } from './fitRigs'
import { createShot } from './fitRenderer'
import { worldShape } from './worldMorph'
import {
  WORLD,
  GUIDE,
  destination,
  offsetFor,
  introFrame,
  initialStory,
  meterPosition,
  tickStory,
  vehicleStory,
} from './worldJourney'

export function useWorldMotion() {
  const root = useRef(),
    panel = useRef(),
    player = useRef(),
    position = useRef({ shape: worldShape(0) })
  const [view, setView] = useState({ index: WORLD, mode: 'intro' })
  const [reduced, reduce] = useState(false)
  useEffect(() => {
    const el = root.current,
      screen = panel.current
    const stage = screen.querySelector('.fit-art')
    const guideAnchor = el.querySelector('.guide-anchor')
    const fitAnchor = el.querySelector('.fit-anchor')
    const orb = screen.querySelector('.orbital')
    const introLayer = screen.querySelector('.world-intro')
    const lab = screen.querySelector('.lab')
    const meter = screen.querySelector('.fit-track')
    const note = screen.querySelector('.fit-note')
    const titles = screen.querySelector('.fit-titles')
    const hint = screen.querySelector('.fit-hint span')
    const destinations = [...screen.querySelector('.destinations').children]
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    reduce(mq.matches)
    const shots = [...stage.children].map((node, i) => createShot(node, i, queue))
    const story = initialStory()
    const bridge = position.current
    let frame = 0,
      near = false,
      mounted = true,
      last = 0,
      staticIndex = WORLD
    let layout,
      bar,
      guide,
      fit,
      travel,
      previous,
      resetGuide = false
    function queue() {
      if (near && mounted && !frame) frame = requestAnimationFrame(paint)
    }
    function measure() {
      bar = parseFloat(getComputedStyle(screen).top) || 0
      guide = guideAnchor.offsetTop
      fit = fitAnchor.offsetTop
      travel = el.offsetHeight - screen.offsetHeight - fit
      layout = {
        width: stage.clientWidth,
        height: stage.clientHeight,
        viewport: screen.clientWidth,
        portrait: getComputedStyle(screen).getPropertyValue('--stack').trim() === '1',
      }
      queue()
    }
    function current() {
      if (travel > 1) return destination(bar - el.getBoundingClientRect().top, guide, fit, travel)
      return { index: staticIndex, open: staticIndex === GUIDE ? 1 : 0, inspect: 0, fraction: 0 }
    }
    function controls(cue) {
      if (hint.textContent !== cue) hint.textContent = cue
      meter.style.transform = 'scaleX(' + meterPosition(story) + ')'
    }
    function introduction(target) {
      const { open, inspect, index, exit } = story
      const guideFrame = introFrame(open, inspect, exit)
      const { shape, caption, studio, introCopy } = guideFrame
      bridge.guide?.(guideFrame, index === GUIDE && target.index < 0, resetGuide)
      resetGuide = false
      lab.style.setProperty('--model', shape.metal * (1 - studio))
      lab.style.setProperty('--exit', studio)
      lab.style.setProperty('--caption', caption)
      bridge.shape = shape
      bridge.redraw?.()
      introLayer.style.setProperty('--sky', 1 - studio)
      introLayer.style.setProperty('--copy', introCopy)
      introLayer.style.setProperty('--hint', shape.routes)
      introLayer.style.setProperty('--brand', shape.brand)
      introLayer.toggleAttribute('data-spinning', !shape.routes)
      introLayer.toggleAttribute('data-formed', !introCopy)
      screen.style.setProperty('--floor', studio)
      orb.style.visibility = shape.light ? 'visible' : 'hidden'
      controls(
        exit ? 'Arriving' : index === GUIDE && inspect > 0.67 ? 'Scroll for bike' : 'Scroll to explore',
      )
    }
    function drive() {
      const { index, progress } = story
      const fitted = pose(progress, index)
      shots[index].render(progress, layout)
      destinations[index].style.opacity = fitted.detail
      screen.style.setProperty('--weather', fitted.detail)
      const right = rigs[vehicles[index].id].direction > 0
      const clear = layout.portrait
        ? 1
        : right
          ? 1 - clamp(fitted.remaining * 7)
          : Math.max(1 - clamp(fitted.distance * 8), clamp((fitted.distance - 0.9) * 10))
      titles.style.opacity = clear
      titles.style.visibility = clear < 0.01 ? 'hidden' : 'visible'
      const reveal = fitted.press * clear
      note.style.opacity = reveal
      note.style.transform = 'translateY(' + (1 - reveal) * 16 + 'px)'
      const phase = progress - index
      let cue = phase < stopped ? 'Arriving' : 'Fitting tyre'
      if (phase >= launch) cue = 'Driving out'
      if (phase >= rest - 0.001)
        cue = index === vehicles.length - 1 ? 'Scroll to search' : 'Scroll for next'
      controls(cue)
    }
    function paint(now) {
      frame = 0
      if (!near) return
      const target = current()
      const dt = Math.min(50, Math.max(1, now - last))
      last = now
      const stationary = mq.matches || travel <= 1
      const moving = !stationary && !navigator.connection?.saveData
      const shot = shots[story.index]
      const playing = tickStory(story, target, dt, {
        canEnter: shot?.canEnter(),
        stationary,
      })
      const { mode, index } = story
      const key = mode + index
      if (key !== previous) {
        previous = key
        setView({ mode, index })
        const warm = Math.max(0, index)
        shots.forEach((s, i) => {
          s.prepare(
            (i === warm && (index >= 0 || moving)) || (moving && index >= 0 && i === index + 1),
            moving,
          )
          if (i !== index) s.hide()
          destinations[i].toggleAttribute('data-leaving', i !== index)
          destinations[i].style.opacity = 0
        })
        if (mode !== 'intro') {
          orb.style.visibility = 'hidden'
          lab.style.setProperty('--model', 0)
          lab.style.setProperty('--caption', 0)
          bridge.guide?.(introFrame(0, 0), false)
        }
      }
      if (mode === 'intro') introduction(target)
      else drive()
      if (playing) queue()
    }
    function seek(index) {
      staticIndex = index
      resetGuide = true
      if (travel > 1) {
        const y =
          window.scrollY + el.getBoundingClientRect().top - bar + offsetFor(index, guide, fit, travel)
        window.scrollTo({ top: y, behavior: 'instant' })
      }
      if (index >= 0 && story.index !== GUIDE) {
        Object.assign(story, vehicleStory(index))
      } else if (index === WORLD) {
        Object.assign(story, initialStory())
      }
      previous = null
      queue()
    }
    player.current = seek
    function syncHash() {
      if (travel > 1) return
      const index = { '#guide': GUIDE, '#world': WORLD, '#fit': 0 }[location.hash]
      if (index != null) seek(index)
    }
    function syncMotion() {
      reduce(mq.matches)
      previous = null
      measure()
      syncHash()
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting
        if (near) {
          measure()
          previous = null
          const target = current()
          if (target.index >= 0) {
            Object.assign(story, vehicleStory(target.index))
            // Returning from the finder should not restart the whole range.
            if (target.fraction > 0.95 && target.index === vehicles.length - 1)
              Object.assign(story, { mode: 'drive', progress: target.index + rest })
          } else if (target.index === WORLD) Object.assign(story, initialStory())
          screen.dataset.assets = 'ready'
          window.addEventListener('scroll', queue, { passive: true })
          queue()
        } else {
          window.removeEventListener('scroll', queue)
          shots.forEach((s) => s.prepare(false, false))
        }
      },
      { rootMargin: '100px 0px -1px' },
    )
    const ro = new ResizeObserver(measure)
    for (const node of [stage, el, orb]) ro.observe(node)
    io.observe(el)
    mq.addEventListener('change', syncMotion)
    window.addEventListener('hashchange', syncHash)
    measure()
    syncHash()
    return () => {
      mounted = false
      cancelAnimationFrame(frame)
      io.disconnect()
      ro.disconnect()
      mq.removeEventListener('change', syncMotion)
      window.removeEventListener('hashchange', syncHash)
      window.removeEventListener('scroll', queue)
      shots.forEach((s) => s.dispose())
    }
  }, [])
  return { root, panel, ...view, reduced, position, seek: (i) => player.current?.(i) }
}
