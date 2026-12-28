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
