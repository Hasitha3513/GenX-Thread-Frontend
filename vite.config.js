import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

// Serve OCR in the same origin. No sidewall data or runtime models use a third-party service.
const models = new Map([
  ['ocr/worker.min.js', 'tesseract.js/dist/worker.min.js'],
  ['ocr/core.wasm.js', 'tesseract.js-core/tesseract-core-lstm.wasm.js'],
  ['ocr/eng.traineddata', '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'],
])
function asset(path) {
  const name = models.get(path)
  const bytes = readFileSync('node_modules/' + name)
  return name.endsWith('.gz') ? gunzipSync(bytes) : bytes
}
const ocrResources = {
  name: 'tyre-reader',
  apply(_, env) {
    return !env.isSsrBuild
  },
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const key = req.url.split('?')[0].slice(1)
      if (!models.has(key)) return next()
      res.setHeader('Content-Type', key.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
      res.end(asset(key))
    })
  },
  generateBundle() {
    for (const fileName of models.keys()) this.emitFile({ type: 'asset', fileName, source: asset(fileName) })
  },
}

// Some preview clients remove the final slash. Keep all four HTML entries reachable.
function useEntryPoints(server) {
  server.middlewares.use((req, _res, next) => {
    if (req.url) req.url = req.url.replace(/^\/(store|login|account|erp)\/?(?=\?|$)/, '/$1/index.html')
    next()
  })
}

export default defineConfig({
  server: {
    proxy: process.env.WORKSPACE_DEV_PROXY === '1' ? { '/api/': 'http://127.0.0.1:4177' } : undefined,
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    ocrResources,
    {
      name: 'commerce-entry-points',
      configureServer: useEntryPoints,
      configurePreviewServer: useEntryPoints,
    },
  ],
  build: {
    rollupOptions: {
      input: ['index.html', 'store/index.html', 'login/index.html', 'account/index.html', 'erp/index.html'],
    },
  },
})
