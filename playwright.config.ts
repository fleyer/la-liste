import { defineConfig, devices } from '@playwright/test'

const PORT = 5199
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}/`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Backend en mémoire (VITE_MOCK=1) : pas besoin de Supabase pour les tests e2e.
  webServer: {
    command: `VITE_MOCK=1 npx vite --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
