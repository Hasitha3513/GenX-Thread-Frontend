import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'vite'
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
  const { render } = await import(pathToFileURL(resolve(outDir, 'render.mjs')))
  let operator = 'admin',
    locale = 'en'
  const db = JSON.stringify(seed())
  globalThis.sessionStorage = { getItem: () => operator }
  globalThis.localStorage = {
    getItem: (k) => (k === 'hmtp:commerce:1' ? db : k === 'hmtp:lang' ? locale : null),
  }
  globalThis.location = { pathname: '/erp/', hash: '' }
  for (const route of [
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
    'sales',
    'books',
    'ledgers',
  ]) {
    location.hash = '#' + route
    const html = render('erp')
    assert.ok(html.includes('<h1>') && (route === 'dashboard' || !html.includes('<h1>Dashboard</h1>')), route)
  }
  operator = 'sales'
  location.hash = '#financials'
  assert.ok(render('erp').includes('<h1>Dashboard</h1>'))
  operator = 'customer'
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
})
