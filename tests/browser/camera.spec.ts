import { test, expect } from '@playwright/test'

test('courier cam streams remote paths without changing the live pilot or their recording', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto('/play/')
  await p.locator('#hud .location').waitFor()
  await p.locator('#loading').waitFor({ state: 'detached' })
  const snapshot = () =>
    p.evaluate(() => {
      const { g } = window.relay
      return {
        physics: [...g.p],
        path: g.path,
        elapsed: g.elapsed,
        location: g.state.route,
        tiles: [...g.core.tiles.slice(0, 24)],
      }
    })
  const before = await p.evaluate(async () => {
    const { g, dispatch } = window.relay
    const pilot = '/tests/pilot.ts',
      modes = '/game/modes.ts',
      session = '/game/session.ts'
    const { Session, idle } = await import(session)
    const { startMode } = await import(modes)
    const { go, suit } = await import(pilot)
    const c = g.core.fork()
    g.state.mode = 'Sandbox'
    g.state.opened = Array.from({ length: 80 }, (_, i) => i)
    for (const id of [0, 79]) {
      const s = startMode('Campaign')
      s.route = id
      s.opened = g.state.opened.slice()
      s.skills = suit(id)
      const driver = new Session(c, s)
      if (!go(driver).success) throw Error('Missing route')
      const l = (g.state.lines[id] = driver.state.lines[id])
      l.fleet = [10000, 4, 1, 2, 3, 5, 6, 77]
    }
    g.refresh()
    // Leave the actual pilot in midair with a recording in progress.
    for (let i = 0; i < 24; i++) g.tick({ ...idle(), z: -1, press: i === 0, held: true })
    dispatch('network')
    return g.state.earned[0]
  })
  const inFlight = await snapshot()
  expect(inFlight.physics[6]).toBe(0)
  expect(inFlight.path.length).toBeGreaterThan(5)
  await p.locator('[data-act="watch:79"]').click()
  await expect(p.locator('#pod-mark')).toBeVisible()
  await expect(p.getByRole('combobox', { name: 'Delivery route' })).toHaveText('Homeward')
  await p.getByRole('button', { name: 'Previous courier' }).click()
  await expect(p.locator('#cam-number')).toHaveText('10000')
  await p.getByRole('button', { name: 'Solo' }).click()
  await expect(p.getByRole('button', { name: 'Solo' })).toHaveAttribute('aria-pressed', 'true')
  await p.getByRole('button', { name: 'Wide' }).click()
  await p.setViewportSize({ width: 320, height: 568 })
  await p.waitForFunction(() => window.relay.view.camera.aspect < 0.6)
  await expect(p.locator('#pod-mark')).toBeVisible()
  const layout = await p.locator('.cam-details').evaluate((el) => el.scrollWidth <= el.clientWidth)
  expect(layout).toBe(true)
  await p.getByRole('combobox', { name: 'Courier model' }).click()
  await p.getByRole('option', { name: 'Glider', exact: true }).click()
  await expect(p.locator('#cam-number')).toHaveText('1')
  await p.getByRole('combobox', { name: 'Delivery route' }).click()
  await p.getByRole('option', { name: 'Sunrise Steps' }).click()
  await expect(p.getByRole('combobox', { name: 'Delivery route' })).toHaveText('Sunrise Steps')
  expect(await p.locator('select:visible').count()).toBe(0)
  await p.keyboard.press('Escape')
  await expect(p.locator('.panel.network')).toBeVisible()
  expect(await snapshot()).toEqual(inFlight)
  expect(await p.evaluate(() => window.relay.g.state.earned[0])).toBeGreaterThan(before)
  await p.keyboard.press('Escape')
  await p.waitForFunction((t) => window.relay.g.elapsed > t, inFlight.elapsed)
  expect(errors).toEqual([])
})
