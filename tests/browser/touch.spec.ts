import { test, expect, type Page } from '@playwright/test'
test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: process.env.CI ? 0.5 : 1,
})
async function touchDevice(p: Page) {
  const cdp = await p.context().newCDPSession(p)
  const fingers = new Map<number, { id: number; x: number; y: number }>()
  const send = (type: 'touchStart' | 'touchEnd' | 'touchMove') =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] })
  const spot = async (selector: string) => {
    const box = await p.locator(selector).boundingBox()
    if (!box) throw Error('Missing ' + selector)
    return [box.x + box.width / 2, box.y + box.height / 2] as const
  }
  return {
    spot,
    press(id: number, x: number, y: number) {
      fingers.set(id, { id, x, y })
      return send('touchStart')
    },
    move(id: number, x: number, y: number) {
      fingers.set(id, { id, x, y })
      return send('touchMove')
    },
    end(id: number) {
      const point = fingers.get(id)!
      fingers.delete(id)
      return cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [point] })
    },
    lift() {
      fingers.clear()
      return send('touchEnd')
    },
  }
}
async function ready(p: Page) {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/play/')
  await p.waitForFunction(() => window.relay?.g.p[6] === 1)
  await p.locator('#loading').waitFor({ state: 'detached' })
  await expect(p.locator('#stick')).toBeVisible()
  return errors
}
test('touch stick and jump cooperate all the way through a station, purchase and deployment', async ({
  page: p,
}) => {
  // CDP can take several rendered frames to acknowledge a touch on a CPU
  // renderer. Stop the test clock between frames while the command travels.
  // The browser still handles real, simultaneous fingers and the unmodified
  // fixed-step loop drives every jump, landing and station transition.
  await p.clock.install()
  const errors = await ready(p)
  const f = await touchDevice(p)
  const [x, y] = await f.spot('#stick'),
    jump = await f.spot('[data-touch=jump]')
  await p.clock.pauseAt(new Date((await p.evaluate(() => Date.now())) + 5000))
  try {
    await f.press(1, x, y)
    await f.move(1, x, y - 53)
    const takeoff = [-3.45, -9.4, -16.15, -22.66]
    let jumps = 0,
      held = false,
      delivered = false
    for (let frame = 0; frame < 86; frame++) {
      // Include large frame intervals, like an entry-level device.
      await p.clock.fastForward([80, 92, 68, 110][frame % 4])
      const pose = await p.evaluate(() => {
        const { g } = window.relay
        return { tile: g.p[6], z: g.p[2], vy: g.p[4], falls: g.state.falls, delivered: !!g.receipt }
      })
      expect(pose.falls, 'missed a touch landing at ' + JSON.stringify(pose)).toBe(0)
      if (pose.delivered) {
        delivered = true
        break
      }
      if (held && !pose.tile && pose.vy < 0) {
        await f.end(2)
        held = false
      } else if (!held && pose.tile === jumps + 1 && pose.z <= takeoff[jumps]) {
        await f.press(2, ...jump)
        held = true
        jumps++
      }
    }
    expect(jumps).toBe(4)
    expect(delivered).toBe(true)
    expect(await p.evaluate(() => window.relay.controls.stick?.sy)).toBe(-1)
    await f.lift()
  } finally {
    await p.clock.resume()
  }
  await p.locator('[data-act=fastbuy]').tap()
  await p.locator('[data-act=fastdeploy]').tap()
  expect(await p.evaluate(() => window.relay.g.state.lines[0].fleet[0])).toBe(1)
  await p.locator('[data-act=rerun]').tap()
  expect(await p.evaluate(() => window.relay.g.route.id)).toBe(0)
  await p.locator('#btn-couriers').tap()
  await p.locator('[data-act="watch:0"]').tap()
  await expect(p.locator('#pod-mark')).toBeVisible()
  const facing = await p.evaluate(() => window.relay.view.camera.quaternion.toArray())
  await f.press(3, 270, 145)
  await f.move(3, 332, 155)
  await f.lift()
  await p.waitForFunction((a) => Math.abs(window.relay.view.camera.quaternion.y - a[1]) > 0.04, facing)
  await p.locator('[data-act=camBack]').tap()
  await p.locator('[data-act="edit:0"]').tap()
  await p.locator('.point-holder [data-act="point:1"]').tap()
  await expect(p.locator('.seek strong')).toContainText('2 /')
  const cmd = p.getByRole('combobox', { name: 'Waypoint command' })
  await cmd.tap()
  await p.getByRole('option', { name: 'Collect' }).tap()
  await expect(cmd).toHaveText('Collect')
  await p.locator('[data-act=applyOrder]').tap()
  await p.locator('[data-act=savePlan]').tap()
  expect(await p.evaluate(() => window.relay.g.state.lines[0].orders[0].command)).toBe('Collect')
  expect(errors).toEqual([])
})
test('multitouch movement, look, pinch and left-handed actions, in portrait and landscape', async ({
  page: p,
}) => {
  await p.clock.install()
  const errors = await ready(p),
    f = await touchDevice(p)
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('[data-act=menu]').tap()
  await p.locator('[data-act=settings]').tap()
  await p.locator('[data-act="optionTab:Touch"]').tap()
  await p.locator('[data-act="toggle:leftHanded"]').tap()
  await p.locator('#screen [data-act=close]').tap()
  const [x, y] = await f.spot('#stick')
  expect(x).toBeGreaterThan(205)
  await f.press(1, x, y)
  await f.move(1, x - 20, y - 18)
  await f.press(2, 148, 384)
  await f.move(2, 184, 418)
  await p.waitForFunction(() => window.relay.view.yaw < -0.23)
  expect(await p.evaluate(() => window.relay.g.p[0])).toBeLessThan(0)
  const [thumb] = await f.spot('#thumb')
  expect(thumb).toBeLessThan(x)
  const r = await p.evaluate(() => window.relay.view.radius)
  await f.press(3, 94, 230)
  await f.move(3, 59, 182)
  await p.waitForFunction((r) => window.relay.view.radius < r, r)
  await f.lift()
  await p.locator('[data-touch=restart]').tap()
  await p.evaluate(() => {
    const r = window.relay
    r.g.state.mode = 'Sandbox'
    r.g.refresh()
  })
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 375, height: 667 },
    { width: 667, height: 375 },
  ]) {
    await p.setViewportSize(viewport)
    await expect(p.locator('[data-touch=reverse]')).toBeVisible()
    const hidden = await p.evaluate(() => {
      return [
        ...document.querySelectorAll<HTMLElement>(
          '#touch [data-touch]:not([hidden]), #dock button:not([hidden])',
        ),
      ]
        .filter((b) => {
          const r = b.getBoundingClientRect()
          return (
            !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) ||
            r.left < 0 ||
            r.top < 0 ||
            r.right > innerWidth ||
            r.bottom > innerHeight
          )
        })
        .map((el) => el.dataset.touch || el.dataset.act)
    })
    expect(hidden).toEqual([])
  }
  // Chain the actual controls in one jump. Waiting on real-time CDP
  // round trips can let a full-power dash run off the next platform and
  // respawn before the last finger even reaches the page.
  await p.clock.pauseAt(new Date((await p.evaluate(() => Date.now())) + 5000))
  try {
    const tap = async (name: string) => {
      await f.press(4, ...(await f.spot('[data-touch=' + name + ']')))
      await p.clock.fastForward(64)
      await f.lift()
      await p.clock.fastForward(32)
    }
    await tap('jump')
    expect(await p.evaluate(() => window.relay.g.p[4])).toBeGreaterThan(0)
    await tap('dash')
    expect(await p.evaluate(() => window.relay.g.p[17] & 4)).toBe(4)
    await tap('reverse')
    const combo = await p.evaluate(() => {
      const { p, fallen } = window.relay.g
      return { flags: p[17] & (4 | 64), reversed: p[28] > 0, fallen }
    })
    expect(combo).toEqual({ flags: 68, reversed: true, fallen: 0 })
  } finally {
    await p.clock.resume()
  }
  expect(errors).toEqual([])
})
