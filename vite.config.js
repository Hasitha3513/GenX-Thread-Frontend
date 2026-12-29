import { defineConfig } from 'vite'
export default defineConfig({
  build: {
    rollupOptions: {
      input: ['index.html', 'store/index.html', 'login/index.html', 'account/index.html', 'erp/index.html'],
    },
  },
})
