import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { origin } from './metadata.mjs'
import {
  vehiclePages,
  directory,
  routes,
  models,
  modelName,
  modelPath,
  variantPath,
  modelForPath,
} from '../src/routes.js'
import { variantList, unknown, catalogue, groupPatterns } from '../src/catalogue.js'

const pages = new Map(routes.map((path) => [path, readFileSync('dist' + path + 'index.html', 'utf8')]))
const graph = (page) =>
  JSON.parse(page.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph']
const hrefs = (html) => [...html.matchAll(/<a [^>]*?href="([^"]+)"/g)].map((m) => m[1])
test('sitemap includes each canonical model and vehicle guide once', () => {
  assert.equal(pages.size, 2 + groupPatterns(catalogue).length + vehiclePages.length)
  assert.equal(vehiclePages.length, 32)
  for (const v of vehiclePages) {
    assert.ok(hrefs(pages.get(directory)).includes(v.path))
    for (const p of v.variants) assert.ok(hrefs(pages.get(v.path)).includes(variantPath(p)))
  }
  const xml = readFileSync('dist/sitemap.xml', 'utf8')
  assert.deepEqual(
    [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
    routes.map((r) => origin + r),
  )
  const robots = readFileSync('dist/robots.txt', 'utf8')
  assert.match(robots, /Allow: \//)
  assert.ok(robots.includes('Sitemap: ' + origin + '/sitemap.xml'))
  assert.match(readFileSync('dist/404.html', 'utf8'), /noindex/)
})
test('every page ships useful HTML, unique head data, social cards and valid JSON before JavaScript', () => {
  const titles = new Set(),
    descriptions = new Set()
  for (const [path, page] of pages) {
    assert.equal((page.match(/<h1[ >]/g) || []).length, 1, path)
    assert.equal((page.match(/<title>/g) || []).length, 1, path)
    assert.ok(page.includes('rel="canonical" href="' + origin + path + '"'))
    assert.ok(page.includes('property="og:url" content="' + origin + path + '"'))
    assert.ok(page.includes('name="twitter:card" content="summary_large_image"'))
    assert.doesNotMatch(page, /noindex|<div id="root"><\/div>/)
    assert.equal((page.match(/<meta name="description"/g) || []).length, 1)
    titles.add(page.match(/<title>(.+?)<\/title>/)[1])
    descriptions.add(page.match(/<meta name="description" content="([^"]+)"/)[1])
    assert.ok(graph(page).length >= 2)
    const card = new URL(page.match(/property="og:image" content="([^"]+)"/)[1])
    assert.ok(existsSync('dist' + card.pathname))
    assert.equal(page.includes('href="/films/work-0.webp"'), path === '/')
    for (const [tag] of page.matchAll(/<img [^>]*src="\/products\/[^>]+>/g)) {
      assert.match(tag, /alt="[^"]+ tyre for [^"]+"/)
    }
  }
  assert.equal(titles.size, pages.size)
  assert.equal(descriptions.size, pages.size)
  assert.equal(graph(pages.get('/'))[0]['@type'], 'AutoPartsStore')
})
test('all models can be reached from home in two ordinary links, with no broken internal links or images', () => {
  const home = pages.get('/')
  assert.ok(hrefs(home).includes(directory))
  const links = hrefs(pages.get(directory))
  for (const m of models) assert.ok(links.includes(modelPath(m)), m.name)
  for (const [path, page] of pages) {
    for (const href of hrefs(page)) {
      const url = new URL(href, origin + path)
      if (url.origin !== origin) continue
      if (['/store/', '/login/', '/account/', '/erp/'].includes(url.pathname)) {
        assert.ok(existsSync('dist' + url.pathname + 'index.html'))
        continue
      }
      assert.ok(pages.has(url.pathname), href)
      if (url.hash) assert.ok(pages.get(url.pathname).includes('id="' + url.hash.slice(1) + '"'), href)
    }
    for (const [, src] of page.matchAll(/(?:src|poster)="(\/[^"]+)"/g))
      assert.ok(existsSync('dist' + src), src)
  }
})
test('model HTML, size options, variant links and structured data stay consistent without inventing offers', () => {
  const seen = new Set()
  for (const t of models) {
    const path = modelPath(t)
    assert.equal(modelForPath(path), t)
    assert.equal(modelForPath(path.slice(0, -1)), t)
    const page = pages.get(path)
    const [data, crumbs] = graph(page)
    assert.equal(data.name, modelName(t))
    assert.equal(crumbs.itemListElement.at(-1).item, origin + path)
    assert.equal(data.image, origin + t.picture)
    assert.ok(page.includes('<h1>' + modelName(t) + '</h1>'))
    assert.ok(page.includes('href="' + t.source + '"'))
    assert.doesNotMatch(JSON.stringify(data), /"(offers|price|review|aggregateRating|availability)":/)
    const list = variantList(t)
    const variants = data.hasVariant || [data]
    assert.equal(variants.length, list.length)
    list.forEach((v, i) => {
      const link = variantPath(v)
      assert.equal(variants[i].url, origin + link)
      assert.ok(!seen.has(link))
      seen.add(link)
      if (list.length > 1) assert.ok(hrefs(page).includes(link))
      if (v.size !== unknown) assert.ok(page.split('<body')[1].includes(v.size))
      if (!v.reference && v.construction === unknown) assert.equal(variants[i].size, undefined)
      else assert.equal(variants[i].size, v.size)
    })
  }
  assert.equal(seen.size, catalogue.length)
})

test('demo store, ERP, account and sign-in are separate working HTML entry points outside search', () => {
  for (const name of ['store', 'login', 'account', 'erp']) {
    const html = readFileSync('dist/' + name + '/index.html', 'utf8')
    assert.match(html, /name="robots" content="noindex, follow"/)
    assert.ok(!pages.has('/' + name + '/'))
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)]
    assert.ok(assets.length > 0)
    for (const [, src] of assets) assert.ok(existsSync('dist' + src))
  }
  for (const html of pages.values()) {
    const links = hrefs(html)
    assert.ok(links.includes('/store/'))
    assert.ok(links.includes('/login/'))
  }
})
