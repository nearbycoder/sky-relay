import { test, expect, type Page } from '@playwright/test'

async function launch(p: Page) {
  await p.goto('/play/')
  await p.locator('#hud .location').waitFor()
  await p.locator('#loading').waitFor({ state: 'detached' })
}
async function opening(p: Page) {
  await p.evaluate(async () => {
    const url = '/game/automation/demonstration.ts'
    const { runOpening } = await import(url)
    const { g } = window.relay
    if (!runOpening(g) || !g.continueJourney() || !g.purchase('double') || !g.deploy(0))
      throw Error('Opening delivery failed')
  })
}
async function saves(p: Page) {
  await p.locator('#hud [data-act=menu]').click()
  await p.locator('[data-act=saves]').click()
  await expect(p.locator('.panel.saves')).toBeVisible()
}

test('reload, export, cancel reset, restore backup and import preserve the full journey', async ({
  page: p,
}) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await launch(p)
  await opening(p)
  await p.reload()
  await p.locator('#hud .location').waitFor()
  const check = async () =>
    expect(
      await p.evaluate(() => {
        const s = window.relay.g.state
        return [s.route, s.skills.double, s.lines[0]?.fleet[0], s.lines[0]?.best.charges]
      }),
    ).toEqual([1, 1, 1, 3])
  await check()
  await saves(p)
  const exported = p.waitForEvent('download')
  await p.locator('[data-act=export]').click()
  const file = await exported
  expect(file.suggestedFilename()).toBe('Sky-Relay-Campaign-1.json')
  await p.locator('[data-act=reset]').click()
  await p.locator('[data-act=cancel]').click()
  await check()
  await p.locator('[data-act=reset]').click()
  await p.locator('[data-act=confirm]').click()
  await p.waitForFunction(() => !window.relay.g.state.lines[0])
  await saves(p)
  await p.locator('[data-act=backup]').click()
  await p.locator('[data-act=confirm]').click()
  await p.waitForFunction(() => !!window.relay.g.state.lines[0])
  await check()
  await saves(p)
  const chooser = p.waitForEvent('filechooser')
  await p.locator('[data-act=import]').click()
  await (await chooser).setFiles(await file.path())
  await expect(p.locator('.panel.confirm')).toContainText('Import save?')
  await p.locator('[data-act=confirm]').click()
  await expect(p.locator('#screen')).toBeHidden()
  await check()
  expect(errors).toEqual([])
})

test('an older tab is protected and cannot overwrite a newer save', async ({ page: p }) => {
  await launch(p)
  const other = await p.context().newPage()
  await launch(other)
  await opening(other)
  expect(await other.evaluate(() => window.relay.panels.store.save(window.relay.g.state, true))).toBe(true)
  await p.bringToFront()
  expect(await p.evaluate(() => window.relay.panels.store.save(window.relay.g.state, true))).toBe(false)
  expect(await p.evaluate(() => window.relay.panels.store.protected)).toBe(true)
  await p.reload()
  await p.locator('#hud .location').waitFor()
  expect(await p.evaluate(() => window.relay.g.state.lines[0].fleet[0])).toBe(1)
  await other.close()
})

test('interrupted writes, corrupted snapshots and offline time recover on the next load', async ({
  page: p,
}) => {
  await launch(p)
  await opening(p)
  const report = await p.evaluate(async () => {
    const { g, panels } = window.relay,
      store = panels.store
    const library = '/game/saves/storage.ts'
    const { SaveStore } = await import(library)
    const codec = '/game/saves/codec.ts'
    const { encode } = await import(codec)
    // Simulate a document killed between the synchronous checkpoint and IDB commit.
    await store.save(g.state)
    const live = structuredClone(g.state)
    live.skills.sprint = 1
    live.saved = Date.now() + 50
    store.checkpoint(live)
    const copy = new SaveStore(g.core, () => {})
    const restored = await copy.init()
    const before = restored.state.balances[0]
    const backed = structuredClone(restored.state)
    backed.saved = Date.now() - 3600000
    // Supply a valid prior image and an unreadable latest image, as a failed
    // application update might leave behind.
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('sky-relay')
      req.onsuccess = () => {
        const tx = req.result.transaction('records', 'readwrite')
        tx.objectStore('records').put(
          { revision: 'damaged', current: '{', prior: encode(g.core, backed) },
          'slot-1',
        )
        tx.oncomplete = () => {
          req.result.close()
          resolve()
        }
        tx.onabort = () => reject(tx.error)
      }
    })
    const recovered = await new SaveStore(g.core, () => {}).init()
    return {
      skill: restored.state.skills.sprint,
      paid: recovered.offline.paid,
      elapsed: (Date.now() - backed.saved) / 1000,
      gained: recovered.state.balances[0] > before,
      recovered: recovered.recovered,
    }
  })
  expect(report.skill).toBe(1)
  // Indexing and reading the backup can take several seconds under software WebGL.
  expect(report.paid).toBeGreaterThanOrEqual(3600)
  expect(report.paid).toBeLessThanOrEqual(report.elapsed)
  expect(report.gained && report.recovered).toBe(true)
})

test('the first hidden workshop shows its upgrade before the award and keeps it on reload', async ({
  page: p,
}) => {
  await p.clock.install()
  await launch(p)
  await opening(p)
  await p.locator('#reward [data-act="rerun"]').click()
  await p.clock.pauseAt(new Date((await p.evaluate(() => Date.now())) + 4500))
  try {
    // These are key edges against the running game clock. Turn right over
    // the second landing, double jump to the cache, then climb the spillway.
    const input: [number, string, boolean][] = [
      [0, 'w', true],
      [700, 'Space', true],
      [1160, 'Space', false],
      [1540, 'Space', true],
      [2000, 'Space', false],
      [2100, 'w', false],
      [2100, 'd', true],
      [2500, 'Space', true],
      [2800, 'Space', false],
      [2850, 'Space', true],
      [2970, 'Space', false],
      [3400, 'w', true],
      [3650, 'Space', true],
      [3850, 'w', false],
      [4110, 'Space', false],
      [4200, 'w', true],
      [4500, 'Space', true],
      [4960, 'Space', false],
      [5000, 'w', false],
      [5000, 'd', false],
    ]
    let elapsed = 0
    const advance = async (until: number) => {
      while (elapsed < until) {
        const step = Math.min(until - elapsed, 80)
        await p.clock.fastForward(step)
        elapsed += step
      }
    }
    await p.clock.fastForward(50)
    for (const [at, key, pressed] of input) {
      await advance(at)
      if (pressed) await p.keyboard.down(key)
      else await p.keyboard.up(key)
    }
    await advance(5600)
    const notice = p.locator('#toast')
    await expect(notice).toContainText('Windthread found')
    await p.clock.fastForward(2550)
    await expect(notice).toContainText('4% of momentum')
    await p.clock.fastForward(1300)
    await expect(notice).toContainText('Award')
    expect(await p.evaluate(() => window.relay.g.state.falls)).toBe(0)
  } finally {
    await p.clock.resume()
  }
  await p.reload()
  await p.locator('#loading').waitFor({ state: 'detached' })
  await p.locator('#hud [data-act=menu]').click()
  await p.locator('[data-act=journal]').click()
  await p.getByRole('button', { name: 'Hardware', exact: true }).click()
  const wind = p.locator('.journal-body .skill.bought').filter({ hasText: 'Windthread' })
  await expect(wind).toContainText('Spillway · 1/5')
  await expect(wind).toContainText('4% of momentum')
})

test('a linked file edited elsewhere keeps its contents and the pause warning stays visible', async ({
  page: p,
}) => {
  // Only the chooser is simulated. Use this test context's own private
  // filesystem for actual reads, writes and external edits.
  await p.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', {
      configurable: true,
      value: async () => {
        const root = await navigator.storage.getDirectory()
        return root.getFileHandle('journey.json', { create: true })
      },
    })
  })
  await launch(p)
  await saves(p)
  const link = p.locator('[data-act=mirror]')
  await link.click()
  await expect(p.locator('[data-act=unlink]')).toBeVisible()
  const read = () =>
    p.evaluate(async () => {
      const file = await (await navigator.storage.getDirectory()).getFileHandle('journey.json')
      return (await file.getFile()).text()
    })
  const first = await read()
  expect(first.length).toBeGreaterThan(100)
  const save = p.locator('[data-act=saveNow]')
  await save.click()
  await expect(p.locator('#toast')).toContainText('Saved to slot')
  expect(await read()).not.toEqual(first)
  await p.evaluate(async () => {
    const file = await (await navigator.storage.getDirectory()).getFileHandle('journey.json')
    const stream = await file.createWritable()
    await stream.write('External revision')
    await stream.close()
  })
  await save.click()
  await expect(link).toBeVisible()
  await expect(p.locator('#toast')).toContainText('Mirror paused')
  await expect(p.locator('.panel.saves')).toContainText('The cloud file changed')
  expect(await read()).toBe('External revision')
  await link.click()
  await expect(p.locator('#toast')).toContainText('new, empty')
  expect(await read()).toBe('External revision')
})
