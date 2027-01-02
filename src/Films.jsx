import React, { useEffect, useRef, useState } from 'react'
import { films, moviePath, nextIndex, posterPath } from './filmLibrary'

const smallFilm = () => matchMedia('(max-width:740px)').matches || navigator.connection?.saveData

// The still stays underneath until a frame has been decoded. Only the on-screen
// film gets a network source, and pausing preserves the exact frame.
export function Reel({ n, active, playing }) {
  const ref = useRef()
  const previous = useRef(false)
  useEffect(() => {
    const v = ref.current
    const entering = active && !previous.current
    previous.current = active
    if (!active) {
      v.pause()
      if (!v.hasAttribute('src')) return
      // Hold the last decoded frame during the outgoing crossfade.
      const release = window.setTimeout(() => {
        v.removeAttribute('src')
        v.load()
      }, 820)
      return () => clearTimeout(release)
    }
    if (entering && v.hasAttribute('src')) v.currentTime = 0
    if (!playing) {
      v.pause()
      return
    }
    if (!v.hasAttribute('src')) v.src = moviePath(n, smallFilm())
    v.muted = true
    v.play().catch(() => {})
    return () => v.pause()
  }, [playing, active, n])
  return (
    <video
      className="hero-film"
      poster={active ? posterPath(n) : undefined}
      aria-hidden="true"
      ref={ref}
      onError={(e) => {
        const v = e.currentTarget
        if (v.hasAttribute('src')) {
          v.removeAttribute('src')
          v.load()
        }
      }}
      playsInline
      muted
      preload="none"
      disablePictureInPicture
      tabIndex="-1"
    />
  )
}
export function FilmPlayer({ initial = 0 }) {
  const [n, set] = useState(initial)
  const film = films[n]
  const ref = useRef()
  useEffect(() => {
    const v = ref.current
    v.play().catch(() => {})
  }, [n])
  return (
    <div className="film-theatre">
      <video
        ref={ref}
        key={n}
        poster={posterPath(film.id)}
        controls
        playsInline
        muted
        src={moviePath(film.id, smallFilm())}
        onEnded={() => {
          set(nextIndex(n, films.length))
        }}
        aria-label={film.name + ' silent film'}
      />
      <div>
        {films.map(({ name }, i) => (
          <button
            key={name}
            onClick={() => {
              if (i === n) {
                ref.current.currentTime = 0
                ref.current.play().catch(() => {})
              } else set(i)
            }}
            aria-pressed={i === n}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}
