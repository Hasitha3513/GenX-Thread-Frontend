import test from 'node:test'
import assert from 'node:assert/strict'
import { designs } from '../src/seasons/designs.js'
import { build } from 'vite'
import { enquiryTypes } from '../src/vehicleGroups.js'
import { seed } from '../src/commerce/domain.js'
import { mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
test('React screens render for representative demo roles and all storefront languages', async (t) => {
  const outDir = await mkdtemp(resolve('.screen-test-'))
  t.after(() => rm(outDir, { force: true, recursive: true }))
  await build({
    configFile: false,
    logLevel: 'error',
    build: {
      ssr: 'tests/render-entry.jsx',
      outDir,
      rollupOptions: { output: { entryFileNames: 'render.mjs' } },
    },
  })
  const { render, renderRequest, renderDesign, signIn, readSession } = await import(
    pathToFileURL(resolve(outDir, 'render.mjs'))
  )
  for (const type of enquiryTypes) {
    const html = renderRequest(type)
    assert.ok(html.includes('<option value="' + type.replaceAll('&', '&amp;') + '" selected="">'), type)
  }
  let operator = 'admin',
    locale = 'en'
  let db = JSON.stringify(seed())
  globalThis.sessionStorage = { getItem: (key) => (key === 'hmtp:session' ? operator : null) }
  globalThis.localStorage = {
    getItem: (k) => (k === 'hmtp:commerce:1' ? db : k === 'hmtp:lang' ? locale : null),
  }
  globalThis.location = { pathname: '/erp/', hash: '' }
  for (const route of [
    'shared',
    'sourcing',
    'service',
    'trade',
    'treasury',
    'engagement',
    'planning',
    'owner',
    'insights',
    'payroll',
    'builder',
    'approvals',
    'routes',
    'dashboard',
    'pos',
    'tills',
    'banking',
    'supLedger',
    'serials',
    'warehouse',
    'claims',
    'financials',
    'authorise',
    'garage',
    'crm',
    'notifications',
    'settings',
    'settings/seasons',
    'sales',
    'books',
    'ledgers',
  ]) {
    location.hash = '#' + route
    const html = render('erp')
    assert.ok(html.includes('<h1>') && (route === 'dashboard' || !html.includes('<h1>Dashboard</h1>')), route)
  }
  location.hash = '#settings/seasons'
  const calendar = render('erp')
  assert.match(calendar, /Website preview/)
  assert.match(calendar, /Add event/)
  assert.match(calendar, /Preview Christmas/)
  for (const [theme, list] of Object.entries(designs)) {
    const distinct = new Set()
    for (const { id } of list) {
      for (const placement of ['hero', 'ribbon', 'shop', 'studio']) {
        const banner = renderDesign(theme, id, placement)
        assert.ok(banner.includes('data-design="' + id + '"'))
        assert.match(banner, /Custom message/)
        assert.match(banner, /hm-(art|cloud)/)
        assert.match(banner, /data-moving="false"/)
        if (placement === 'hero') distinct.add(banner.match(/<svg[\s\S]*?<\/svg>/)[0])
      }
    }
    assert.equal(distinct.size, list.length, theme)
  }
  operator = 'sales'
  assert.ok(!render('erp').includes('Add event'))
  location.hash = '#financials'
  assert.ok(render('erp').includes('<h1>Dashboard</h1>'))
  operator = 'customer'
  location.pathname = '/store/'
  location.hash = '#shop'
  location.search = '?category=Wheel%20Loaders'
  const filtered = render('store')
  assert.ok(filtered.includes('<option value="Wheel Loaders" selected="">'))
  assert.ok(filtered.includes('>2 Models<'))
  location.search = ''
  for (locale of ['en', 'si', 'ta']) {
    location.pathname = '/store/'
    location.hash = '#shop'
    assert.ok(render('store').includes('lang="' + locale + '"'))
    location.pathname = '/account/'
    for (const route of ['shop', 'services', 'garage']) {
      location.hash = '#' + route
      assert.ok(render('account', true).includes('<h1>'))
    }
  }
  await t.test('Staff sessions cannot follow a matching name to another branch or survive revocation', () => {
    const saved = new Map()
    globalThis.sessionStorage = {
      getItem: (k) => saved.get(k),
      setItem: (k, v) => saved.set(k, v),
      removeItem: (k) => saved.delete(k),
    }
    location.pathname = '/erp/'
    location.hash = '#treasury'
    location.replace = () => {}
    const data = seed(),
      staff = {
        kind: 'staff',
        id: 'EMP1',
        employee: 'HR1',
        role: 'Accounts',
        branch: 'HQ',
        active: true,
        login: 'staff-pay',
        name: 'Accounts',
        readOnly: false,
      }
    const profile = [
      { kind: 'employee', id: 'HR1', name: 'Pay', code: 'HR1', joined: '2020-01-01' },
      { kind: 'employment', id: 'TERMS1', employee: 'HR1', from: '2020-01' },
    ]
    data.ops.push(staff, ...profile)
    const branch = seed()
    branch.branchId = 'BR2'
    branch.ops.push({ ...staff, branch: 'BR2' }, ...profile)
    data.branches = [branch]
    db = JSON.stringify(data)
    signIn(staff.login)
    assert.equal(readSession().role, 'Accounts')
    saved.set('hmtp:branch', 'BR2')
    assert.equal(readSession(), null)
    assert.match(render('erp'), /Workspace access changed/)
    saved.set('hmtp:branch', 'HQ')
    staff.active = false
    db = JSON.stringify(data)
    assert.equal(readSession(), null)
    assert.match(render('erp'), /Sign in again/)
  })
})
