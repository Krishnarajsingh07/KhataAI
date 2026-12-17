import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Phase 2: read PORT from env so the dev server port is configurable without
// code changes (useful when 5173 is taken or when running in a container).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const devPort = Number(env.VITE_DEV_PORT) || 5173

  return {
    plugins: [react(), tailwindcss()],

    server: {
      port: devPort,
    },

    // Phase 3: Vitest configuration — co-located with Vite so test and build
    // share the same alias/plugin config without a separate vitest.config.js.
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/tests/setup.js'],
      include: ['src/**/*.{test,spec}.{js,jsx}'],
    },

    build: {
      rollupOptions: {
        output: {
          // Phase 2: manual chunks via function form (required by Vite 8 / Rolldown).
          // Splits the bundle into stable, cacheable pieces so a UI-only change
          // doesn't bust the Recharts or PDF cache.
          manualChunks(id) {
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'vendor-react'
            }
            if (id.includes('node_modules/react-router')) {
              return 'vendor-router'
            }
            if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-') || id.includes('node_modules/es-toolkit')) {
              return 'vendor-recharts'
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-lucide'
            }
            if (id.includes('node_modules/jspdf') || id.includes('node_modules/html2canvas')) {
              return 'vendor-pdf'
            }
          },
        },
      },
    },
  }
})
