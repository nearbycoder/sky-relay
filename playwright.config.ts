import { defineConfig } from '@playwright/test'
const ci = !!process.env.CI
const port = Number(process.env.RELAY_PORT || (ci ? 5199 : 5198))
const baseURL = `http://127.0.0.1:${port}`
export default defineConfig({
  testDir: './tests/browser',
  timeout: ci ? 150_000 : 45_000,
  expect: { timeout: ci ? 20_000 : 5000 },
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url: baseURL + '/play/',
    reuseExistingServer: !ci,
  },
  use: {
    baseURL,
    browserName: 'chromium',
    channel: ci ? undefined : 'chromium',
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    // CI runners use software WebGL. Keep the same CSS viewport and reduce GPU work.
    deviceScaleFactor: ci ? 0.5 : 1,
    storageState: ci
      ? {
          cookies: [],
          origins: [
            {
              origin: baseURL,
              localStorage: [
                { name: 'sky-relay.settings', value: JSON.stringify({ quality: 'Low', backend: 'WebGL 2' }) },
              ],
            },
          ],
        }
      : undefined,
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
