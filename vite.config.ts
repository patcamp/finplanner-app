import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    testTimeout: 30_000,
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts', 'src/tax/**/*.ts'],
      exclude: ['**/*.test.ts', 'src/engine/worker.ts', 'src/engine/trialWorker.ts'],
      thresholds: {
        lines: 90,
        functions: 80,
        'src/engine/**': { lines: 90 },
        'src/tax/**': { lines: 90 },
      },
    },
  },
})
