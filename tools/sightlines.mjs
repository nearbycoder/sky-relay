// Sample the view from a full circle around every discovered workshop.
// This test positions the camera explicitly. The traversal tests in tests/
// independently prove these places can be reached using player input.
import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 810 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const origin = process.env.RELAY_ORIGIN || 'http://127.0.0.1:5198'
  await page.goto(origin + '/play/?capture=1')
  await page.waitForFunction(() => window.relay?.g)
  const failures = await page.evaluate(async () => {
    const { g, view } = window.relay
    const { checkWorkshops } = await import('/tests/sightlines.ts')
    return checkWorkshops(g, view)
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(failures, [], 'Scenery blocks the camera')
  console.log('Clear sightlines at 640 workshop camera poses')
} finally {
  await browser.close()
}
