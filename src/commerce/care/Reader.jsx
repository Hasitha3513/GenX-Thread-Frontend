import React, { useState, useEffect } from 'react'
import { ScanLine } from 'lucide-react'
import { readMarks, validWeek } from './matching.js'
import { dateKey } from '../domain.js'
export function Reader({ use, batch = false }) {
  const [marks, set] = useState({ size: '', dot: '' }),
    [image, preview] = useState(''),
    [busy, progress] = useState(''),
    [message, say] = useState('')
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image)
    },
    [image],
  )
  async function read(file) {
    if (!file) return
    if (!/image\/(png|jpeg|webp)/.test(file.type) || file.size > 12e6) {
      say('Choose JPG, PNG or WebP under 12 MB.')
      return
    }
    const url = URL.createObjectURL(file)
    preview(url)
    set({ size: '', dot: '' })
    say('')
    progress('Loading local reader…')
    let worker
    try {
      const bitmap = await createImageBitmap(file)
      const factor = Math.min(1, 1850 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width * factor
      canvas.height = bitmap.height * factor
      const ctx = canvas.getContext('2d')
      ctx.filter = 'grayscale(1) contrast(140%)'
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      const { createWorker } = await import('tesseract.js')
      worker = await createWorker('eng', 1, {
        workerPath: location.origin + '/ocr/worker.min.js',
        corePath: location.origin + '/ocr/core.wasm.js',
        langPath: location.origin + '/ocr',
        gzip: false,
        cacheMethod: 'none',
        workerBlobURL: false,
        logger: (m) => {
          if (m.status === 'recognizing text') progress('Reading ' + Math.round(100 * m.progress) + '%')
        },
      })
      await worker.setParameters({ tessedit_pageseg_mode: '11' })
      const { data } = await worker.recognize(canvas)
      const result = readMarks(data.text)
      set(result)
      say(
        (result.size || result.dot
          ? 'Confirm the highlighted size and week against the original photo.'
          : 'No clear markings. Retake a closer photo or type the values.') +
          ' ' +
          data.text.trim().slice(0, 100),
      )
    } catch {
      say('Image could not be read. Retry with a sharper photo or enter the values below.')
    } finally {
      await worker?.terminate()
      progress('')
    }
  }
  const valid = !marks.dot || validWeek(marks.dot, dateKey())
  return (
    <div className="care-reader stack">
      <small>
        Photograph the size and DOT line straight on in good light. Processing stays on this device.
      </small>
      <label className="field">
        Sidewall photo
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={!!busy}
          onChange={(e) => {
            read(e.target.files[0])
            e.target.value = ''
          }}
        />
      </label>
      {image && <img src={image} alt="Check the sidewall markings" />}
      <small role="status">{busy || message}</small>
      <div className="two">
        <label className="field">
          Tyre size
          <input
            placeholder="205/55R16"
            value={marks.size}
            onChange={(e) => set({ ...marks, size: e.target.value })}
          />
        </label>
        <label className="field">
          DOT week / year
          <input
            value={marks.dot}
            maxLength={4}
            placeholder="1225"
            onChange={(e) => set({ ...marks, dot: e.target.value })}
          />
        </label>
      </div>
      {!valid && (
        <small role="alert">Check the week and year. Future and invalid weeks cannot be used.</small>
      )}
      {marks.dot && valid && (
        <small>
          Week {+marks.dot.slice(0, 2)} · 20{marks.dot.slice(2)}
        </small>
      )}
      <button
        type="button"
        className="btn gold"
        disabled={!!busy || !valid || !(batch ? marks.dot : marks.size.trim())}
        onClick={() => use(marks)}
      >
        <ScanLine />
        {batch ? 'Use confirmed DOT' : 'Search this size'}
      </button>
    </div>
  )
}
