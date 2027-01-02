import { t } from './suite/locale'
import { useState } from 'react'
import { z } from 'zod'
import { device } from '../services/storage/browser'
import { save } from '../services/storage/download'

const ids = z.array(z.string())
const basket = z.array(
  z.object({ id: z.string().min(1), qty: z.number().int().positive().max(999) }).passthrough(),
)
type Entries = z.infer<typeof basket> | string[]

// The source and destination are separate browser writes. Keep a receipt until
// the exact source basket has been cleared. Never store checkout form fields.
const cleanup = z.object({
  source: z.string(),
  receipt: z.union([
    z.object({ ref: z.string().min(1) }),
    z.object({ target: z.string().startsWith('hmtp:basket:'), result: z.string() }),
  ]),
})
type Receipt = z.infer<typeof cleanup>['receipt']
const cleanupKey = (key: string) => 'hmtp:cleanup:' + key

function pending(key: string, raw: string | null) {
  if (!raw || raw === '[]' || !key.startsWith('hmtp:basket:')) return null
  const saved = device.read(cleanupKey(key))
  if (saved === null) return null
  const record = cleanup.parse(JSON.parse(saved))
  return record.source === raw ? record.receipt : null
}

function readList(key: string) {
  let raw: string | null = null
  try {
    raw = device.read(key)
    const schema = key.startsWith('hmtp:basket:') ? basket : ids
    return {
      raw,
      receipt: pending(key, raw),
      items: raw === null ? [] : schema.parse(JSON.parse(raw)),
      error: '',
    }
  } catch {
    return { raw, receipt: null, items: [], error: 'could not be read. The original was left in place.' }
  }
}

// A bad preference or basket must never trigger a download of the business ledger.
export function useLocalList(key: string, label: string, confirmed?: (ref: string) => boolean) {
  const [record, set] = useState(() => readList(key))
  function isCurrent() {
    if (record.error || record.receipt) return false
    try {
      if (device.read(key) === record.raw && !pending(key, record.raw)) return true
      set({ ...record, error: 'changed in another tab. Reload before editing.' })
    } catch {
      set({ ...record, error: 'could not be checked. Check browser storage and reload.' })
    }
    return false
  }
  function write(items: Entries) {
    if (!isCurrent()) return false
    try {
      const raw = JSON.stringify(items)
      // Retire a stale marker before a deliberate new basket can have the same contents.
      if (key.startsWith('hmtp:basket:') && device.read(cleanupKey(key)) !== null)
        device.remove(cleanupKey(key))
      device.write(key, raw)
      set({ raw, items, receipt: null, error: '' })
      return true
    } catch {
      set({ ...record, error: 'could not be saved. Check browser storage and reload.' })
      return false
    }
  }
  function finish(receipt: Receipt, retry = false) {
    try {
      const raw = device.read(key)
      if (raw !== record.raw || JSON.stringify(pending(key, raw)) !== JSON.stringify(receipt))
        throw Error('Changed basket')
      if (retry && 'target' in receipt && device.read(receipt.target) !== receipt.result)
        throw Error('Changed destination')
      device.write(key, '[]')
      device.remove(cleanupKey(key))
      set({ raw: '[]', items: [], receipt: null, error: '' })
    } catch {
      set({ ...readList(key), error: 'could not be saved. Check browser storage and reload.' })
    }
  }

  function consume(receipt: Receipt, commit: () => boolean) {
    if (!record.raw || !isCurrent()) return false
    const marker = cleanupKey(key)
    device.write(marker, JSON.stringify({ source: record.raw, receipt }))
    let saved = false
    try {
      saved = commit()
    } finally {
      if (!saved) device.remove(marker)
    }
    if (saved) finish(receipt)
    return saved
  }

  const receipt = record.receipt
  if (receipt) {
    const checkout = 'ref' in receipt
    let verified = false
    try {
      verified = checkout ? !!confirmed?.(receipt.ref) : device.read(receipt.target) === receipt.result
    } catch {
      // Do not infer success when the destination cannot be checked.
    }
    const notice = (
      <div className="panel wrap" role="alert">
        {verified
          ? checkout
            ? t('Order or review request saved.')
            : t('Guest items merged.')
          : t('Check the destination before clearing this basket.')}
        {checkout && <strong> {receipt.ref} </strong>}
        {record.error && (
          <span>
            {t(label)} {t(record.error)}
          </span>
        )}
        {!verified && !checkout && (
          <button type="button" className="btn" onClick={() => finish(receipt)}>
            {t('Discard')}
          </button>
        )}
        {verified && (
          <button type="button" className="btn" onClick={() => finish(receipt, true)}>
            {t('Finish cleanup')}
          </button>
        )}
      </div>
    )
    return [[], write, notice, isCurrent, consume] as const
  }
  const translate = label === 'Notification history' ? (text: string) => text : t
  const warning = record.error && (
    <div className="panel wrap" role="alert">
      {translate(label)} {translate(record.error)}{' '}
      {record.raw !== null && (
        <button
          type="button"
          className="btn"
          onClick={() => save(record.raw ?? '', 'HMTP-' + label.toLowerCase().replaceAll(' ', '-') + '.json')}
        >
          {translate('Export original ' + label.toLowerCase())}
        </button>
      )}
    </div>
  )
  return [record.items, write, warning, isCurrent, consume] as const
}
