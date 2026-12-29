import { test, expect, type Page } from '@playwright/test'
import type { Session } from '../../game/session'
import type { Controls } from '../../engine/input'
import type { Panels } from '../../game/ui/panels'
import type { Viewport } from '../../engine/rendering/renderer'
declare global {
  interface Window {
    relay: {
      g: Session
      view: Viewport
      controls: Controls
      panels: Panels
      dispatch: (action: string) => void
    }
  }
}

async function load(p: Page) {
  const errors: string[] = []
  p.on('pageerror', (error) => errors.push(error.message))
  await p.goto('/play/')
  await p.waitForFunction(() => window.relay?.g.p[6] === 1)
  await p.locator('#loading').waitFor({ state: 'detached' })
  return errors
}
test('launch, record a route, spend, deploy and improve the same line', async ({ page: p }) => {
  const errors = await load(p)
  // Drive through the actual DOM handlers. Synchronize key events to physics state
  // instead of wall time, including under a software-only headless renderer.
  const run = async (shortcut: boolean) => {
    await p.evaluate(
      (fast) =>
        new Promise<void>((resolve, reject) => {
          const g = window.relay.g,
            fall = g.state.falls
          let n = 0,
            held = false,
            left = fast
          const key = (code: string, down: boolean) =>
            window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
          key('KeyW', true)
          if (left) key('KeyA', true)
          const testRun = () => {
            if (g.receipt || g.state.falls !== fall || g.elapsed > 10) {
              key('KeyW', false)
              key('KeyA', false)
              key('Space', false)
              if (g.receipt) resolve()
              else reject(Error('Failed to land at ' + g.position))
              return
            }
            const [x, , z, , vy, , support] = g.p
            if (left && x < -2.92) {
              key('KeyA', false)
              left = false
            }
            if (held && (support > 0 || (fast && n === 1 && vy < 2.15))) {
              key('Space', false)
              held = false
            }
            if (
              !held &&
              ((support > 0 && support < 5 && z < [-99, -3.38, -9.38, -16, -22.66][support]) ||
                (fast && n === 1 && !support && vy < 2.15))
            ) {
              key('Space', true)
              held = true
              n++
            }
            requestAnimationFrame(testRun)
          }
          testRun()
        }),
      shortcut,
    )
  }
  await run(false)
  await expect(p.locator('#reward strong')).toContainText('Relay online')
  await expect(p.locator('#screen')).toBeHidden()
  expect(await p.evaluate(() => window.relay.g.state.route)).toBe(1)
  await expect(p.locator('#fork-left')).toBeVisible()
  await expect(p.locator('#fork-right')).toBeVisible()
  await p.locator('#reward [data-act="fastbuy"]').click()
  await p.locator('#reward [data-act="fastdeploy"]').click()
  const earned = await p.evaluate(() => window.relay.g.state.balances[0])
  await p.waitForFunction((v) => window.relay.g.state.balances[0] > v, earned)
  await p.locator('#reward [data-act="rerun"]').click()
  await run(true)
  expect(await p.evaluate(() => window.relay.g.receipt?.data.improvement)).toBeGreaterThan(0.12)
  expect(await p.evaluate(() => window.relay.g.receipt?.data.run.shortcut)).toBe(true)
  await expect(p.locator('#reward strong')).toContainText('New best')
  await p.locator('#reward [data-act="rerun"]').click()
  await p.keyboard.press('u')
  await expect(p.locator('.panel.upgrades')).toBeVisible()
  await p.keyboard.press('Escape')
  await p.keyboard.press('c')
  await expect(p.locator('.panel.couriers')).toBeVisible()
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await expect(p.getByRole('button', { name: 'Resume', exact: true })).toBeFocused()
  await p.keyboard.press('Shift+Tab')
  const close = p.getByRole('button', { name: 'Close menu' })
  await expect(close).toBeFocused()
  await p.keyboard.press('Shift+Tab')
  await expect(p.getByRole('link', { name: 'Back to website' })).toBeFocused()
  await p.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await p.keyboard.press('Shift+Tab')
  await p.keyboard.press('Shift+Tab')
  await p.keyboard.press('Shift+Tab')
  await expect(p.locator('[data-act="settings"]')).toBeFocused()
  await p.keyboard.press('Enter')
  await expect(p.locator('.tabrow .active')).toBeFocused()
  await p.keyboard.press('ArrowDown')
  const graphics = p.getByRole('combobox', { name: 'Graphics' })
  await expect(graphics).toBeFocused()
  await p.keyboard.press('Enter')
  await p.keyboard.press('End')
  await expect(p.locator('.choice-popup .highlight')).toHaveText('High')
  await p.keyboard.press('Escape')
  await expect(graphics).toBeFocused()
  await p.keyboard.press('Tab')
  const renderer = p.getByRole('combobox', { name: 'Renderer', exact: true })
  await expect(renderer).toBeFocused()
  await p.keyboard.press('Enter')
  await p.keyboard.press('End')
  await p.keyboard.press('Enter')
  await expect(renderer).toHaveText('WebGL 2')
  await expect(renderer).toBeFocused()
  await p.keyboard.press('Tab')
  const adaptive = p.getByRole('switch', { name: 'Adaptive resolution' })
  await expect(adaptive).toBeFocused()
  await expect(adaptive).toBeChecked()
  await p.keyboard.press('Space')
  await expect(adaptive).not.toBeChecked()
  expect(await p.evaluate(() => JSON.parse(localStorage.getItem('sky-relay.settings')!).adaptive)).toBe(false)
  await p.keyboard.press('Escape')
  await expect(p.locator('#world')).toBeFocused()
  expect(errors).toEqual([])
})
test('tablet and phone canvases size correctly', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  const errors = await load(p)
  const one = await p.locator('#world').boundingBox()
  expect(one?.width).toBe(390)
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await p.setViewportSize({ width: 915, height: 412 })
  await expect(p.locator('#world')).toHaveCSS('width', '915px')
  const sizes = await p.evaluate(() => {
    const view = window.relay.view
    view.resize()
    const initial = view.canvas.width
    for (let i = 0; i < 60; i++) view.adapt(1 / 30)
    const reduced = view.canvas.width
    const css = view.canvas.clientWidth
    const aspect = view.camera.aspect
    window.relay.panels.settings.update('adaptive', false)
    for (let i = 0; i < 180; i++) view.adapt(1 / 30)
    return { initial, reduced, css, aspect, restored: view.canvas.width, dpr: devicePixelRatio }
  })
  expect(sizes.css).toBe(915)
  expect(sizes.aspect).toBeCloseTo(915 / 412)
  if (sizes.dpr > 0.6) expect(sizes.reduced).toBeLessThan(sizes.initial)
  else expect(sizes.reduced).toBe(sizes.initial)
  expect(sizes.restored).toBe(sizes.initial)
  expect(errors).toEqual([])
})

test('keyboard movement can stop on the visible island turf and step back onto the station', async ({
  page,
}) => {
  await page.goto('/play/?capture=1')
  await page.waitForFunction(() => window.relay?.g.p[6] === 1)
  const advance = (ticks: number) =>
    page.evaluate((n) => {
      const { g, controls, view } = window.relay
      for (let j = 0; j < n; j++) g.tick(controls.read(1 / 120))
      view.frame(g, 1 / 60)
      return { x: g.p[0], y: g.p[1], support: g.p[6], falls: g.state.falls }
    }, ticks)
  await page.keyboard.down('d')
  await advance(108)
  await page.keyboard.up('d')
  const onGrass = await advance(90)
  expect(onGrass.x).toBeGreaterThan(6.5)
  expect(onGrass.support).toBeGreaterThan(1)
  expect(onGrass.falls).toBe(0)
  const height = await page.evaluate(async () => {
    const module = '/tests/sightlines.ts'
    const { turfHeight } = await import(module)
    const { g, view } = window.relay
    return turfHeight(view, g.p[0], g.p[2])
  })
  expect(onGrass.y).toBeCloseTo(height, 4)
  await page.keyboard.down('a')
  const returned = await advance(48)
  await page.keyboard.up('a')
  expect(returned.support).toBe(1)
  expect(returned.y).toBe(0)
  expect(returned.falls).toBe(0)
})
