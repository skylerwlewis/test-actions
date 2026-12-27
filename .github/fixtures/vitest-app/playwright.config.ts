import { defineConfig, devices } from '@playwright/test';

// The smoke test's mocked preview is a localhost BASE_URL, so this serves the
// app there. Without BASE_URL, `npm run build` must have already run.
const previewURL = process.env.BASE_URL;
const baseURL = previewURL || 'http://localhost:4173';
const serve = `npx vite preview --strictPort --port ${new URL(baseURL).port}`;

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'test-results/playwright-results.json' }],
  ],
  use: { baseURL },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL },
    },
  ],
  webServer: {
    command: previewURL ? `npm run build && ${serve}` : serve,
    url: baseURL,
  },
});
