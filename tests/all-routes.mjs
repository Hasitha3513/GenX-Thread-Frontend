import { build } from 'vite'
import { readFileSync } from 'node:fs'
import { seed, profile } from '../src/commerce/domain.js'
import { canOpen } from '../src/commerce/access.js'
await build({
  configFile: false,
  logLevel: 'error',
  build: {
    ssr: 'tests/render-entry.jsx',
    outDir: '.vite/audit',
    rollupOptions: { output: { entryFileNames: 'render.mjs' } },
  },
})
const { render } = await import('../.vite/audit/render.mjs')
const source = readFileSync('src/commerce/erp/ERP.jsx', 'utf8')
const routes = [
  ...source
    .split('const sections = [')[1]
    .split('\n]')[0]
    .matchAll(/^      \['([^']+)'/gm),
].map((x) => x[1])
const db = seed()
let operator = 'admin',
  lang = 'en'
globalThis.sessionStorage = { getItem: (k) => (k === 'hmtp:session' ? operator : null) }
globalThis.localStorage = {
  getItem: (k) => (k === 'hmtp:commerce:1' ? JSON.stringify(db) : k === 'hmtp:lang' ? lang : null),
}
globalThis.location = { pathname: '/erp/', hash: '', search: '' }
let count = 0,
  errors = []
for (operator of ['admin', 'sales', 'accounts', 'stock']) {
  const choice = routes.filter((r) => canOpen(profile[operator].role, r, db))
  let ok = 0
  for (const r of choice) {
    location.hash = '#' + r
    try {
      const html = render('erp')
      if (!html.includes('<h1>') || (r !== 'dashboard' && html.includes('<h1>Dashboard</h1>')))
        throw Error('unexpected title')
      ok++
      count++
    } catch (e) {
      errors.push([operator, r, e.message])
    }
  }
  console.log(operator, ok, 'of', choice.length)
}
operator = 'customer'
for (lang of ['en', 'si', 'ta'])
  for (const [path, hash] of [
    ['/store/', ''],
    ['/store/', '#saved'],
    ['/store/', '#cart'],
    ['/account/', ''],
    ['/account/', '#garage'],
    ['/account/', '#services'],
  ]) {
    globalThis.location = { pathname: path, hash, search: '' }
    try {
      const html = render('store', path === '/account/')
      if (html.length < 300) throw Error('Insufficient markup')
      count++
    } catch (e) {
      errors.push([lang, path, hash, e.message])
    }
  }
console.log({ count, errors })
if (!routes.length || errors.length) process.exitCode = 1
