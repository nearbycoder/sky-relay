import { test, expect, type Page } from '@playwright/test'
type Pad = {
  index: number
  connected: boolean
  axes: number[]
  buttons: { value: number; pressed: boolean }[]
}
declare global {
  interface Window {
    testPad: Pad
    autoJump: boolean
  }
}
async function load(p: Page) {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    const pad: Pad = (window.testPad = {
      index: 0,
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    })
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => {
        if (window.autoJump) {
          const g = window.relay.g
          const tile = g.p[6]
          if (g.receipt || g.state.falls) {
            window.autoJump = false
            pad.axes[1] = 0
            pad.buttons[0].pressed = false
          } else {
            pad.axes[1] = -1
            // Release A on descent. A slow frame can land beyond the next
            // takeoff point, where holding it would miss the fresh press.
            if (!tile && g.p[4] < 0) pad.buttons[0].pressed = false
            if (tile > 0)
              pad.buttons[0].pressed = tile < 5 && g.p[2] < [-99, -3.45, -9.4, -16.15, -22.66][tile]
          }
        }
        return pad.connected ? [pad] : []
      },
    })
  })
  await p.goto('/play/')
  await p.waitForFunction(() => window.relay?.g.p[6] === 1)
  await p.locator('#loading').waitFor({ state: 'detached' })
  return errors
}
const tap = async (p: Page, button: number) =>
  p.evaluate(async (n) => {
    const advance = () =>
      new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    window.testPad.buttons[n].pressed = true
    await advance()
    window.testPad.buttons[n].pressed = false
    await advance()
  }, button)
test('Xbox input records a route, navigates menus, edits and returns control to the mouse', async ({
  page: p,
}) => {
  const errors = await load(p)
  await p.evaluate(() => (window.autoJump = true))
  await p.waitForFunction(() => !window.autoJump)
  expect(await p.evaluate(() => window.relay.g.state.falls)).toBe(0)
  await expect(p.locator('#reward')).toBeVisible()
  await expect(p.locator('#btn-upgrades .x-Y')).toBeVisible()
  await expect(p.locator('#help .x-A')).toBeVisible()
  await tap(p, 3)
  await expect(p.locator('.panel.upgrades')).toBeVisible()
  await expect(p.locator('.pad-legend')).toBeVisible()
  await tap(p, 13)
  await expect(p.locator('[data-act="buy:double"]')).toBeFocused()
  await tap(p, 0)
  expect(await p.evaluate(() => window.relay.g.state.skills.double)).toBe(1)
  await tap(p, 1)
  await tap(p, 12)
  await expect(p.locator('.panel.couriers')).toBeVisible()
  // Navigate the hangar with a D-pad, including the route selector and buy controls.
  for (let i = 0; i < 38; i++) {
    if (await p.evaluate(() => document.activeElement?.getAttribute('data-act') === 'deploy')) break
    await tap(p, 5)
  }
  await expect(p.locator('[data-act="deploy"]')).toBeFocused()
  await tap(p, 0)
  expect(await p.evaluate(() => window.relay.g.state.lines[0].fleet[0])).toBe(1)
  for (let i = 0; i < 38; i++) {
    if (await p.evaluate(() => document.activeElement?.getAttribute('data-act') === 'edit:0')) break
    await tap(p, 5)
  }
  await tap(p, 0)
  await expect(p.locator('.survey-plane.edit')).toBeVisible()
  const target = await p.locator('.seek strong').innerText()
  await tap(p, 7)
  expect(await p.locator('.seek strong').innerText()).not.toBe(target)
  await tap(p, 5)
  await expect(p.locator('.tabrow .active')).toHaveText('Transfers')
  await tap(p, 1)
  await expect(p.locator('.panel.network')).toBeVisible()
  for (let i = 0; i < 10; i++) {
    const state = await p.evaluate(() => [
      document.activeElement?.getAttribute('data-act'),
      !!document.activeElement?.closest('.throughput'),
    ])
    if (state[0] === 'watch:0') break
    await tap(p, state[1] ? 15 : 13)
  }
  await expect(p.locator('[data-act="watch:0"]')).toBeFocused()
  await tap(p, 0)
  await expect(p.locator('#pod-mark')).toBeVisible()
  await expect(p.locator('.cam-guide .x-B')).toBeVisible()
  await tap(p, 1)
  await expect(p.locator('.panel.network')).toBeVisible()
  await tap(p, 1)
  await expect(p.locator('#screen')).toBeHidden()
  await tap(p, 14)
  expect(await p.evaluate(() => window.relay.g.route.id)).toBe(0)
  await tap(p, 9)
  await expect(p.locator('.resume [data-act=close]')).toBeFocused()
  await tap(p, 13)
  await expect(p.locator('.menugrid [data-act=map]')).toBeFocused()
  await tap(p, 15)
  await expect(p.locator('.menugrid [data-act=upgrades]')).toBeFocused()
  await tap(p, 0)
  await tap(p, 1)
  await expect(p.locator('.menuinner')).toBeVisible()
  await tap(p, 9)
  await p.evaluate(() => {
    window.testPad.axes[1] = -0.6
  })
  await p.waitForFunction(() => window.relay.g.p[5] < -1)
  await p.evaluate(() => {
    window.testPad.connected = false
  })
  await p.waitForFunction(() => window.relay.g.p[5] === 0)
  await expect(p.locator('body')).toHaveAttribute('data-input', 'keys')
  await p.mouse.move(520, 490)
  await p.mouse.down()
  await p.mouse.move(615, 515, { steps: 6 })
  await p.mouse.up()
  expect(Math.abs(await p.evaluate(() => window.relay.view.yaw))).toBeGreaterThan(0.2)
  expect(errors).toEqual([])
})
test('Xbox sticks respect drift, adjust settings and unlock all traversal commands', async ({ page: p }) => {
  const errors = await load(p)
  await p.evaluate(() => {
    window.testPad.axes = [0.03, -0.048, 0.09, -0.04]
  })
  const wait = () =>
    p.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  await wait()
  expect(await p.evaluate(() => window.relay.g.started)).toBe(false)
  await p.evaluate(() => {
    window.testPad.axes = [0, 0, 0.71, -0.31]
  })
  await wait()
  await expect(p.locator('body')).toHaveAttribute('data-input', 'pad')
  expect(await p.evaluate(() => window.relay.view.yaw)).toBeLessThan(0)
  await p.evaluate(() => window.testPad.axes.fill(0))
  await tap(p, 9)
  for (let i = 0; i < 5; i++) await tap(p, 13)
  await expect(p.locator('.menugrid [data-act=settings]')).toBeFocused()
  await tap(p, 0)
  await tap(p, 13)
  const quality = p.getByRole('combobox', { name: 'Graphics' })
  await expect(quality).toBeFocused()
  const initial = await quality.innerText()
  const next = initial === 'Low' ? 'Balanced' : 'Low'
  await tap(p, 0)
  await expect(p.getByRole('listbox')).toBeVisible()
  await tap(p, 13)
  await tap(p, 1)
  await expect(quality).toHaveText(initial)
  await tap(p, 0)
  await tap(p, initial === 'Low' ? 13 : 12)
  await tap(p, 0)
  await expect(quality).toHaveText(next)
  for (let i = 0; i < 4; i++) await tap(p, 5)
  await expect(p.locator('.tabrow .active')).toHaveText('Gamepad')
  await tap(p, 13)
  await expect(p.locator('input[data-option=padLook]')).toBeFocused()
  await tap(p, 15)
  expect(await p.evaluate(() => window.relay.controls.opts.padLook)).toBeGreaterThan(1)
  await tap(p, 13)
  await tap(p, 15)
  expect(await p.evaluate(() => window.relay.controls.opts.deadZone)).toBeGreaterThan(0.14)
  await tap(p, 9)
  await p.evaluate(() => {
    const { g } = window.relay
    g.state.mode = 'Sandbox'
    g.refresh()
  })
  await tap(p, 0)
  await tap(p, 1)
  expect(await p.evaluate(() => window.relay.g.p[17] & 4)).toBeTruthy()
  await p.evaluate(() => {
    window.testPad.buttons[4].pressed = true
  })
  await tap(p, 15)
  expect(await p.evaluate(() => window.relay.g.p[17] & 64)).toBeTruthy()
  await p.evaluate(() => {
    window.testPad.buttons[4].pressed = false
  })
  await tap(p, 7)
  expect(await p.evaluate(() => window.relay.g.p[17] & 32)).toBeTruthy()
  expect(errors).toEqual([])
})
