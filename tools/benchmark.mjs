// Measure real animation-frame presentation, including GPU work. Use only a
// local development server. The shipping build exposes no automation hooks.
import { chromium } from 'playwright'
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  p.on('pageerror', (e) => {
    console.error(e.message)
    process.exitCode = 1
  })
  if (process.env.WEBGL)
    await p.addInitScript(() =>
      localStorage.setItem('sky-relay.settings', JSON.stringify({ backend: 'WebGL 2' })),
    )
  const origin = process.env.RELAY_ORIGIN || 'http://127.0.0.1:5198'
  await p.goto(origin + '/play/')
  await p.waitForFunction(() => window.relay?.g.p[6] === 1)
  await p.evaluate(async () => {
    const { g, view, settings, controls } = window.relay
    const { runOpening } = await import('/game/automation/demonstration.ts')
    const { startMode } = await import('/game/modes.ts')
    settings.adaptive = false
    settings.sound = false
    settings.fps = true
    window.runBench = async (name, quality, index, bots) => {
      settings.quality = quality
      g.state = startMode('Campaign')
      g.rebuild()
      if (bots) {
        if (!runOpening(g)) throw Error('Input failed')
        g.state.mode = 'Sandbox'
        g.state.opened = Array.from({ length: 80 }, (_, i) => i)
        for (let i = 0; i < 8; i++) if (!g.deploy(0, i, bots / 8)) throw Error('Crew failed')
        g.rebuild()
        g.events = []
      } else if (index) {
        g.state = startMode('Sandbox')
        g.travel(index)
      }
      const timings = []
      const frames = (total, collect = false) =>
        new Promise((resolve) => {
          let previous = 0
          const draw = (stamp) => {
            if (collect && previous) timings.push(stamp - previous)
            previous = stamp
            view.yaw = 0.19 * Math.sin(0.001 * stamp)
            if (--total <= 0) resolve()
            else requestAnimationFrame(draw)
          }
          requestAnimationFrame(draw)
        })
      await frames(54)
      await frames(181, true)
      const stamp = timings.toSorted((a, b) => a - b)
      const fps = (timings.length * 1000) / timings.reduce((a, b) => a + b, 0)
      const percentile = (n) => Number(stamp[Math.ceil(stamp.length * n) - 1].toFixed(2))
      const result = {
        name,
        backend: view.backend,
        quality,
        bots,
        fps: +fps.toFixed(1),
        median: percentile(0.5),
        p95: percentile(0.95),
        p99: percentile(0.99),
        dropped: timings.filter((t) => t > 25).length,
        triangles: view.render.info.render.triangles,
      }
      controls.clear()
      return result
    }
  })
  for (const scenario of [
    ['Sunrise Steps', 'Balanced', 0, 0],
    ['Connected skyways', 'Balanced', 18, 0],
    ['Automation', 'Balanced', 0, 16000],
    ['High automation', 'High', 0, 16000],
    ['Low automation', 'Low', 0, 16000],
  ]) {
    console.log(JSON.stringify(await p.evaluate((args) => window.runBench(...args), scenario)))
  }
} finally {
  await browser.close()
}
