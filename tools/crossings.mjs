// Record deterministic controls in a second Wasm instance, then replay
// the actual last four seconds before each junction and the first second
// beyond it. Unlike the steady-state benchmark this includes scenery changes.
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
  await p.goto(origin + '/play/?capture=1')
  await p.waitForFunction(() => window.relay?.g.p[6] === 1)
  await p.evaluate(
    async (bots) => {
      const { g, view, settings, hud } = window.relay
      const { Session, idle } = await import('/game/session.ts')
      const { Core } = await import('/engine/core.ts')
      const { startMode } = await import('/game/modes.ts')
      const { go, suit } = await import('/tests/pilot.ts')
      const { couriers, allowed } = await import('/game/automation/network.ts')
      settings.sound = false
      settings.fps = true
      const c = await Core.load()
      window.cross = async (id) => {
        const s = startMode('Campaign')
        s.route = id
        s.opened = Array.from({ length: id + 2 }, (_, i) => i)
        s.skills = suit(id)
        const driver = new Session(c, structuredClone(s))
        const log = [],
          original = driver.tick.bind(driver)
        driver.tick = (i) => {
          log.push(i)
          original(i)
        }
        if (!go(driver).success) throw Error('Cannot finish crossing ' + id)
        if (bots) {
          s.skills.memory = 1
          s.skills.warehouse = 25
          const line = (s.lines[id] = structuredClone(driver.state.lines[id]))
          const models = couriers.flatMap((_, i) => (allowed(s, line, i) ? [i] : []))
          for (let i = 0; i < bots; i++) line.fleet[models[i % models.length]]++
        }
        g.state = s
        g.time = 0
        g.rebuild()
        const start = Math.max(0, log.length - 480)
        for (let i = 0; i < start; i++) g.tick(log[i])
        const each = async () => new Promise((res) => requestAnimationFrame(res))
        const frame = () => {
          for (const e of g.events) {
            if (e.position) view.fx.burst(e.position, e.type, view.t)
          }
          g.events.length = 0
          view.frame(g, 1 / 60)
          hud.tick(1 / 60, false)
        }
        for (let i = 0; i < 30; i++) {
          await each()
          frame()
        }
        const times = [],
          cpu = [],
          slow = []
        let last = await each()
        const mid = Math.floor((log.length - start) / 2)
        for (let k = 0; k < mid + 60; k++) {
          const tick = performance.now()
          for (let n = start + 2 * k; n < start + 2 * k + 2; n++) {
            g.tick(log[n] ?? idle())
            if (g.result) g.continueJourney()
          }
          frame()
          const js = performance.now() - tick
          cpu.push(js)
          const stamp = await each()
          times.push(stamp - last)
          if (stamp - last > 24 || js > 15) slow.push([k - mid, +(stamp - last).toFixed(1), +js.toFixed(1)])
          last = stamp
        }
        return {
          bots,
          from: id,
          to: g.route.id,
          backend: view.backend,
          frames: times.length,
          p95: +times.toSorted((a, b) => a - b)[Math.floor(times.length * 0.95)].toFixed(1),
          max: +Math.max(...times).toFixed(1),
          maxCpu: +Math.max(...cpu).toFixed(1),
          drops: times.filter((t) => t > 25).length,
          slow: slow.slice(0, 9),
        }
      }
    },
    Number(process.env.BOTS || 0),
  )
  for (const id of [0, 9, 19, 29, 39, 49, 59, 69, 79]) {
    console.log(JSON.stringify(await p.evaluate((n) => window.cross(n), id)))
    if (process.env.SHOTS) await p.screenshot({ path: 'build/landing' + id + '.png' })
  }
} finally {
  await browser.close()
}
