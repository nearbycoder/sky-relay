// Capture the running game on a local development origin. No game data is
// published by this tool. The QA browser has its own ephemeral save store.
import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1740, height: 978 }, deviceScaleFactor: 1 })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 200))
})
await mkdir('build', { recursive: true })
try {
  await p.goto((process.env.RELAY_ORIGIN || 'http://127.0.0.1:5198') + '/play/')
  await p.waitForFunction(() => !!window.relay)
  await p.addStyleTag({ content: '#hud,#toast,#flash,#loading{display:none!important}' })
  await p.evaluate(() => {
    const { g, view, settings } = window.relay
    settings.quality = 'High'
    settings.trails = false
    settings.adaptive = false
    settings.sound = false
    settings.hints = false
    g.state.mode = 'Sandbox'
    g.refresh()
  })
  // eye and aim, in metres relative to each junction
  const views = [
    [0, [-9.8, 6.2, 7.4], [2.2, 2.7, -18.6]],
    [10, [9.7, 6.85, 5.7], [-8, 4, -23]],
    [20, [-11, 10.7, 2.3], [8.6, 5, -23]],
    [30, [14.4, 6.5, -2.66], [-8, 3.1, -23]],
    [40, [-8.75, 8.8, 8.95], [7, 4, -24]],
    [50, [11.5, 8.31, 1.2], [-6, 3, -22.9]],
    [60, [12.6, 8.9, 3], [1.5, 2.4, -26]],
    [70, [-8.3, 6, 1.3], [2.4, 5.42, -42]],
  ]
  for (let j = 0; j < views.length; j++) {
    if (process.argv[2] && !process.argv.slice(2).includes(String(j))) continue
    const [id, eye, aim] = views[j]
    await p.evaluate((id) => {
      const { g, view } = window.relay
      g.travel(id)
      view.freeCamera = true
    }, id)
    await p.waitForFunction((id) => window.relay.view.world.chunks.has(id), id)
    await p.evaluate(
      ([eye, aim]) => {
        const { view } = window.relay
        view.camera.position.set(...eye)
        view.camera.lookAt(...aim)
        view.camera.fov = 59
        view.camera.updateProjectionMatrix()
      },
      [eye, aim],
    )
    await p.waitForTimeout(780)
    const frame = await p.screenshot({ path: 'build/gallery' + j + '.png' })
    await sharp(frame)
      .webp({ quality: 91, effort: 5 })
      .toFile('public/art/world-' + j + '.webp')
    console.log('District', j, await p.evaluate(() => window.relay.view.backend))
  }
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  await browser.close()
}
