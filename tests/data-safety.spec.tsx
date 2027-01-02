import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { Provider, useApp } from '../src/commerce/context'
import { readOutbox } from '../src/services/storage/outbox'
import { load, MissingBranch } from '../src/services/storage/workspace'
import { device, workspaceKey as key } from '../src/services/storage/browser'
import { useLocalList } from '../src/commerce/localList'
import * as downloads from '../src/services/storage/download'
import { backupText, inspectBackup } from '../src/commerce/review/office'
import { storageKey } from '../src/services/storage/subscription'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

it.each(['', '{bad', 'null', '[]', '{"settings":{},"products":[]}'])(
  'preserves invalid workspace %j',
  (raw) => {
    localStorage.setItem(key, raw)
    expect(() => load()).toThrow()
    expect(localStorage.getItem(key)).toBe(raw)
  },
)

it('initializes only an absent workspace and reopens it without writes', () => {
  const root = load()
  const write = vi.spyOn(device, 'write')
  expect(load().revision).toBe(root.revision)
  expect(write).not.toHaveBeenCalled()
})

function mount() {
  sessionStorage.setItem('hmtp:session', 'admin')
  let post: () => Promise<boolean> = () => Promise.reject(Error('Missing provider'))
  function Panel() {
    const { run, db } = useApp() as unknown as {
      run: (action: object) => Promise<boolean>
      db: { products: object[] }
    }
    post = () => run({ type: 'product', ...db.products[0], active: false })
    return <div>Active panel</div>
  }
  render(
    <Provider>
      <Panel />
    </Provider>,
  )
  return post
}

it.each([null, key, 'corrupt'])('stops using stale state after %s', (event) => {
  mount()
  const raw = event === 'corrupt' ? '{bad' : null
  if (raw === null) localStorage.removeItem(key)
  else localStorage.setItem(key, raw)
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: event === null ? null : key, newValue: raw }))
  })
  expect(screen.queryByText('Active panel')).toBeNull()
  expect(localStorage.getItem(key)).toBe(raw)
})

it('keeps the original workspace on quota failure', async () => {
  const post = mount()
  const before = device.read(key)
  vi.spyOn(device, 'write').mockImplementation(() => {
    throw new DOMException('Storage full', 'QuotaExceededError')
  })
  await act(async () => {
    expect(await post()).toBe(false)
  })
  expect(device.read(key)).toBe(before)
  expect(screen.getByRole('alert').textContent).toMatch(/storage/i)
})

it('refuses a competing save without writing or queuing it', async () => {
  const post = mount()
  const original = device.read(key)
  const request = vi.fn((_name: string, _options: LockOptions, write: LockGrantedCallback<void>) =>
    write(null),
  )
  vi.stubGlobal('navigator', { locks: { request } })
  await act(async () => {
    expect(await post()).toBe(false)
  })
  expect(request).toHaveBeenCalledWith(key, { ifAvailable: true }, expect.any(Function))
  expect(device.read(key)).toBe(original)
  expect(screen.getByRole('alert').textContent).toMatch(/another tab/)
})

it('rejects stale forms by revision even without Web Locks', async () => {
  const post = mount()
  const initial = load().revision
  vi.stubGlobal('navigator', {})
  await act(async () => {
    expect(await Promise.all([post(), post()])).toEqual([true, false])
  })
  expect(load().revision).toBe(initial + 1)
  expect(screen.getByRole('alert').textContent).toMatch(/another tab/)
})

const cartKey = 'hmtp:basket:guesthmtp:cart'
it.each(['{bad', '', '[null]', '{}', '[{"id":"demo","qty":-1}]'])(
  'isolates cart %j and exports only its original',
  (raw) => {
    localStorage.setItem(key, 'private workspace fixture')
    localStorage.setItem(cartKey, raw)
    const download = vi.spyOn(downloads, 'save').mockImplementation(() => {})
    const { result } = renderHook(() => useLocalList(cartKey, 'Cart'))
    render(<>{result.current[2]}</>)
    fireEvent.click(screen.getByRole('button', { name: 'Export original cart' }))
    expect(download).toHaveBeenCalledExactlyOnceWith(raw, 'HMTP-cart.json')
    expect(result.current[1]([])).toBe(false)
    expect(localStorage.getItem(cartKey)).toBe(raw)
    expect(localStorage.getItem(key)).toBe('private workspace fixture')
  },
)
it('does not overwrite a cart changed after opening the store', () => {
  const { result } = renderHook(() => useLocalList(cartKey, 'Cart'))
  const other = JSON.stringify([{ id: 'demo', qty: 2 }])
  device.write(cartKey, other)
  act(() => {
    expect(result.current[3]()).toBe(false)
    expect(result.current[1]([])).toBe(false)
  })
  expect(device.read(cartKey)).toBe(other)
})
it('preserves a legacy workspace when opening with existing business records', () => {
  const db = load()
  delete db.vouchers
  delete db.statements
  const original = JSON.stringify(db)
  device.write(key, original)
  expect(load().vouchers).toEqual([])
  expect(device.read(key)).toBe(original)
})
it('keeps the backup dry run independent from subscription and local outbox data', () => {
  const root = load()
  device.write(storageKey, 'other-subscription-fixture')
  device.write('hmtp:handover:HQ:agent', 'other-delivery-fixture')
  const raw = backupText(root)
  expect(raw).not.toContain('other-subscription-fixture')
  expect(raw).not.toContain('other-delivery-fixture')
  const totals = inspectBackup(raw)
  localStorage.clear()
  expect(inspectBackup(raw)).toEqual(totals)
  expect(localStorage.length).toBe(0)
})
it('rejects a write after deletion even before a storage event arrives', async () => {
  const post = mount()
  localStorage.removeItem(key)
  await act(async () => {
    expect(await post()).toBe(false)
  })
  expect(device.read(key)).toBeNull()
  expect(screen.queryByText('Active panel')).toBeNull()
})
it('does not commit an action if the session changes while waiting for a lock', async () => {
  const post = mount()
  const before = device.read(key)
  vi.stubGlobal('navigator', {
    locks: {
      request: async (_key: string, _options: LockOptions, write: LockGrantedCallback<void>) => {
        sessionStorage.removeItem('hmtp:session')
        write({ name: key, mode: 'exclusive' })
      },
    },
  })
  await act(async () => {
    expect(await post()).toBe(false)
  })
  expect(device.read(key)).toBe(before)
})

it('preserves guest items when the destination basket cannot be written', () => {
  const guest = JSON.stringify([{ id: 'demo', qty: 1 }])
  device.write(cartKey, guest)
  const target = 'hmtp:basket:customerhmtp:cart'
  const { result } = renderHook(() => useLocalList(target, 'Cart'))
  vi.spyOn(device, 'write').mockImplementation(() => {
    throw new DOMException('Storage full', 'QuotaExceededError')
  })
  act(() => {
    expect(result.current[1]([{ id: 'demo', qty: 1 }])).toBe(false)
  })
  expect(device.read(cartKey)).toBe(guest)
  expect(device.read(target)).toBeNull()
  expect(result.current[0]).toEqual([])
})

it.each([{ agents: {} }, { settings: [] }, { docs: [null] }, { customers: [{}] }, { ops: null }])(
  'does not seed over invalid legacy data %j',
  (bad) => {
    const db = load()
    delete db.ops
    const raw = JSON.stringify({ ...db, ...bad })
    device.write(key, raw)
    expect(() => load()).toThrow()
    expect(device.read(key)).toBe(raw)
  },
)

it('rejects a malformed nested branch before writing a sample team', () => {
  const db = load()
  delete db.ops
  const raw = JSON.stringify({ ...db, branches: [{ ...db, branchId: 'B1', agents: [null] }] })
  device.write(key, raw)
  expect(() => load()).toThrow()
  expect(device.read(key)).toBe(raw)
})

it('stops a stale branch form without writing to HQ', async () => {
  const db = load()
  device.write(key, JSON.stringify({ ...db, branches: [{ ...db, branchId: 'B1' }] }))
  sessionStorage.setItem('hmtp:branch', 'B1')
  const post = mount()
  const original = JSON.stringify(db)
  device.write(key, original)
  await act(async () => {
    expect(await post()).toBe(false)
  })
  expect(device.read(key)).toBe(original)
  expect(screen.queryByText('Active panel')).toBeNull()
})

const customerKey = 'hmtp:basket:customerhmtp:cart'
const one = [{ id: 'T1', qty: 1 }]

it('a failed destination commit leaves the source available for a normal retry', () => {
  device.write(cartKey, JSON.stringify(one))
  const { result } = renderHook(() => useLocalList(cartKey, 'Guest basket'))
  expect(result.current[4]({ target: customerKey, result: JSON.stringify(one) }, () => false)).toBe(false)
  expect(result.current[3]()).toBe(true)
  expect(device.read(cartKey)).toBe(JSON.stringify(one))
  expect(device.read(customerKey)).toBeNull()
})

it('does not save an order when its cleanup receipt cannot be written', () => {
  device.write(customerKey, JSON.stringify(one))
  const { result } = renderHook(() => useLocalList(customerKey, 'Cart'))
  const commit = vi.fn(() => true)
  vi.spyOn(device, 'write').mockImplementation(() => {
    throw Error('Storage full')
  })
  expect(() => result.current[4]({ ref: 'INV-1' }, commit)).toThrow('Storage full')
  expect(commit).not.toHaveBeenCalled()
  expect(device.read(customerKey)).toBe(JSON.stringify(one))
})

it('keeps the basket when committing the order fails after writing the receipt', () => {
  device.write(customerKey, JSON.stringify(one))
  const { result } = renderHook(() => useLocalList(customerKey, 'Cart'))
  expect(() =>
    result.current[4]({ ref: 'INV-1' }, () => {
      throw Error('Storage full')
    }),
  ).toThrow('Storage full')
  expect(result.current[3]()).toBe(true)
  expect(device.read(customerKey)).toBe(JSON.stringify(one))
})

it.each(['INV-1', 'AUTH-2'])(
  'blocks stale checkout after %s and permits an intentional repeat after cleanup',
  (ref) => {
    device.write(customerKey, JSON.stringify(one))
    const useCart = () => useLocalList(customerKey, 'Cart', (id) => id === ref)
    const stale = renderHook(useCart)
    const { result } = renderHook(useCart)
    const write = device.write
    const blocked = vi.spyOn(device, 'write').mockImplementation((k, v) => {
      if (k === customerKey) throw Error('Storage full')
      write(k, v)
    })
    const commit = vi.fn(() => true)
    act(() => {
      expect(result.current[4]({ ref }, commit)).toBe(true)
    })
    blocked.mockRestore()
    act(() => {
      expect(stale.result.current[4]({ ref }, commit)).toBe(false)
    })
    const reopened = renderHook(useCart)
    render(<>{reopened.result.current[2]}</>)
    expect(screen.getByRole('alert').textContent).toContain(ref)
    fireEvent.click(screen.getByRole('button', { name: 'Finish cleanup' }))
    expect(device.read(customerKey)).toBe('[]')
    expect(commit).toHaveBeenCalledTimes(1)
    act(() => {
      expect(reopened.result.current[1](one)).toBe(true)
    })
    act(() => {
      expect(reopened.result.current[4]({ ref: 'INV-3' }, commit)).toBe(true)
    })
    expect(commit).toHaveBeenCalledTimes(2)
  },
)

it('keeps newer items when a basket changes during posting', () => {
  device.write(customerKey, JSON.stringify(one))
  const newer = JSON.stringify([{ id: 'T2', qty: 4 }])
  const { result } = renderHook(() => useLocalList(customerKey, 'Cart'))
  act(() => {
    expect(
      result.current[4]({ ref: 'INV-1' }, () => {
        device.write(customerKey, newer)
        return true
      }),
    ).toBe(true)
  })
  expect(device.read(customerKey)).toBe(newer)
})

it('rejects a missing selected branch before first-use initialization', () => {
  sessionStorage.setItem('hmtp:branch', 'not-present')
  expect(() => load()).toThrow(MissingBranch)
  expect(device.read(key)).toBeNull()
})

it('retains legacy sample-team initialization when optional lists are absent', () => {
  const db = load()
  delete db.ops
  delete db.agents
  device.write(key, JSON.stringify(db))
  expect(load().revision).toBe(db.revision + 1)
  expect(load().agents.length).toBeGreaterThan(0)
})

it('checks delivery queue shape, agent, branch and duplicate receipt IDs before sync', () => {
  const storage = 'hmtp:handover:HQ:agent'
  const receipt = {
    type: 'route',
    step: 'Deliver',
    id: 'INV-1',
    operator: 'agent',
    branch: 'HQ',
    version: 2,
    offline: true,
    requestId: 'REQ-1',
    note: 'Test delivery',
    collected: '10',
  }
  const read = () => readOutbox(storage, 'HQ', 'agent')
  expect(read().rows).toEqual([])
  for (const data of [
    [null],
    {},
    [receipt, receipt],
    [{ ...receipt, operator: 'agent2' }],
    [{ ...receipt, branch: 'B1' }],
    [{ ...receipt, collected: 'oops' }],
  ]) {
    const raw = JSON.stringify(data)
    device.write(storage, raw)
    expect(read()).toEqual({ raw, rows: null })
    expect(device.read(storage)).toBe(raw)
  }
  device.write(storage, JSON.stringify([receipt]))
  expect(read().rows).toEqual([receipt])
  vi.spyOn(device, 'read').mockImplementation(() => {
    throw Error('Unavailable')
  })
  expect(read()).toEqual({ raw: null, rows: null })
})
