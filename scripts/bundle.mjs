import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const assets = (process.argv[2] || 'dist') + '/assets/'
const bundles = readdirSync(assets)
  .filter((f) => f.endsWith('.js'))
  .map((file) => {
    const bytes = readFileSync(assets + file)
    return { file, raw: bytes.length, gzip: gzipSync(bytes, { level: 6 }).length }
  })
if (!bundles.length) throw Error('Build before measuring bundles')
console.table(bundles.sort((a, b) => b.gzip - a.gzip))
console.log(
  'Application JavaScript, including lazy chunks',
  Object.fromEntries(['raw', 'gzip'].map((k) => [k, bundles.reduce((n, x) => n + x[k], 0)])),
)
