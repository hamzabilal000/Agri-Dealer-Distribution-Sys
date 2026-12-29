import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // React and the other libraries stay in their own file. After an update of the shop pages the phone does not load them again.
        codeSplitting: { groups: [{ name: 'libs', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|axios|react-hot-toast|goober)[\\/]/ }] },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5005',
        changeOrigin: true,
      },
    },
  },
})
