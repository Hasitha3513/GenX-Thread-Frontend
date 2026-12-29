import React, { useState } from 'react'
import { MessageCircle, Copy, Check } from 'lucide-react'
import { storeNumber } from './catalogue'
import { Select } from './ui'
import { enquiryText } from './enquiry'

export function Request({ context = {} }) {
  const [type, pick] = useState(context.type || '')
  const [mark, setMark] = useState(context.mark || '')
  const [qty, setQty] = useState(1)
  const [notes, edit] = useState('')
  const [copied, done] = useState('')
  const text = enquiryText({ type, mark, qty, notes })
  const valid = !!(mark.trim() || notes.trim())
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      done('Copied')
    } catch {
      const d = document.getElementById('ask-text')
      d.focus()
      d.select()
      done('Select Copy on your device')
    }
  }
  return (
    <div className="enquiry" onChange={() => done('')}>
      <p>
        Ask HMTP about any tyre, including sizes outside the catalogue. Enter a size or tell us what you
        drive.
      </p>
      <Select
        label="Vehicle type"
        blank="Any vehicle"
        options={[
          'Motorcycle or scooter',
          'Car, van or SUV',
          'Bus or road truck',
          'Farm tractor or implement',
          'Heavy machinery',
          'Forklift or industrial',
          'Other',
        ]}
        value={type}
        change={pick}
      />
      <div className="ask-line">
        <label>
          Tyre size or model
          <input
            data-focus
            value={mark}
            maxLength={90}
            onChange={(e) => setMark(e.target.value)}
            placeholder="e.g. 205/55R16"
          />
        </label>
        <label>
          Quantity
          <input
            type="number"
            min={1}
            max={999}
            value={qty}
            onChange={(e) =>
              setQty(
                e.target.value === '' ? '' : Math.min(999, Math.max(1, Math.floor(Number(e.target.value)))),
              )
            }
            onBlur={() => !qty && setQty(1)}
          />
        </label>
      </div>
      <label>
        Vehicle and other details
        <textarea
          value={notes}
          maxLength={450}
          onChange={(e) => edit(e.target.value)}
          rows={2}
          placeholder="Vehicle model, front or rear, preferred brand or delivery town"
        />
      </label>
      {valid && (
        <label className="message-draft">
          Your request
          <textarea id="ask-text" readOnly rows="4" value={text} />
        </label>
      )}
      <div className="actions">
        {valid ? (
          <a
            className="btn primary"
            href={'https://wa.me/' + storeNumber + '?text=' + encodeURIComponent(text)}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle />
            WhatsApp HMTP
          </a>
        ) : (
          <button className="btn primary" disabled>
            <MessageCircle />
            WhatsApp HMTP
          </button>
        )}
        <button className="btn border" disabled={!valid} onClick={copy}>
          {copied ? <Check /> : <Copy />}Copy
        </button>
        <output role="status">{copied}</output>
      </div>
      <p className="ask-note">
        Review your message and add a tyre photo in WhatsApp before sending. HMTP will need to confirm stock
        and pricing.
      </p>
    </div>
  )
}
