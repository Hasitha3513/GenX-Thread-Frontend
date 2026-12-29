import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { renderToString } from 'react-dom/server'
import { createElement } from 'react'
import { App } from '../.vite/ssr/app.js'
import { routes } from '../src/routes.js'
import { headFor, origin } from './metadata.mjs'

const shell = readFileSync('dist/index.html', 'utf8')
const font = readdirSync('dist/assets').find((f) => /^barlow-condensed-latin-800-italic-.*\.woff2$/.test(f))
if (!shell.includes('<div id="root"></div>') || !shell.includes('<!--metadata-->'))
  throw Error('Missing page slots')
for (const path of routes) {
  let page = shell.replace(/<!--metadata-->[\s\S]*?<!--end-metadata-->/, () => headFor(path))
  if (path !== '/') page = page.replace(/<link [^>]*href="\/films\/work-0\.webp"[^>]*>/, '')
  if (font)
    page = page.replace(
      '</head>',
      '<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/' + font + '">\n  </head>',
    )
  const body = renderToString(createElement(App, { path }))
  mkdirSync('dist' + path, { recursive: true })
  writeFileSync(
    'dist' + path + 'index.html',
    page.replace('<div id="root"></div>', () => '<div id="root">' + body + '</div>'),
  )
}
const locations = routes.map((path) => '  <url><loc>' + origin + path + '</loc></url>').join('\n')
writeFileSync(
  'dist/sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    locations +
    '\n</urlset>\n',
)
writeFileSync('dist/robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: ' + origin + '/sitemap.xml\n')
writeFileSync(
  'dist/404.html',
  `<!doctype html><html lang="en-LK"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | HMTP</title><style>body{margin:15vh 7%;font:1.1rem/1.5 system-ui;background:#0b0c0d;color:white}a{color:#ffb921}h1{font-size:clamp(2rem,6vw,4.5rem);margin-bottom:.6rem}</style></head><body><a href="/"><img width="219" height="81" src="/hmtp.webp" alt="Heavy Machinery Tyre Point"></a><h1>Page not found</h1><p>Check the address or <a href="/tyres/">browse the tyre catalogue</a>.</p></body></html>`,
)
console.log('Generated ' + routes.length + ' pages and sitemap.')
