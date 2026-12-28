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
    const { g, view, hud } = window.relay
    const { Raycaster } = await import('/node_modules/three/build/three.module.js')
    const { suit } = await import('/tests/pilot.ts')
    const { vec } = await import('/engine/rendering/art.ts')
    const problems = []
    for (let id = 0; id < 80; id++) {
      g.state.opened = Array.from({ length: id + 1 }, (_, i) => i)
      g.state.skills = suit(id)
      g.travel(id)
      const where = g.route.blocks.findIndex((b) => b.tag === 'hollow')
      g.p.set(g.route.blocks[where].at)
      g.p[6] = where + 1
      g.p[19] = g.p[1]
      g.events = []
      g.state.discoveries = [id]
      g.pendingAwards = []
      view.load(g)
      for (let j = 0; j < 8; j++) {
        view.yaw = (Math.PI * j) / 4
        view.pitch = 0.232
        view.reset = true
        view.frame(g, 0.02)
        hud.tick(0.02, false)
        const cam = view.camera,
          to = vec(...g.position)
        to.y += 1.13
        const direction = to.sub(cam.position),
          length = direction.length()
        const ray = new Raycaster(cam.position, direction.normalize(), cam.near, length - 0.62)
        const candidates = []
        view.stage.traverseVisible((o) => {
          if (o.isMesh && o.material && !o.material.transparent) candidates.push(o)
        })
        const hit = ray.intersectObjects(candidates, false)[0]
        if (hit) problems.push([g.route.name, j * 45, hit.object.geometry.type, hit.instanceId])
      }
    }
    return problems
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(failures, [], 'Scenery blocks the camera')
  console.log('Clear sightlines at 640 workshop camera poses')
} finally {
  await browser.close()
}
