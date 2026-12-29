import { defineConfig } from 'vite'

// Some preview clients remove the final slash. Keep all four HTML entries reachable.
function useEntryPoints(server) {
  server.middlewares.use((req, _res, next) => {
    if (req.url) req.url = req.url.replace(/^\/(store|login|account|erp)\/?(?=\?|$)/, '/$1/index.html')
    next()
  })
}

export default defineConfig({
  plugins: [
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
