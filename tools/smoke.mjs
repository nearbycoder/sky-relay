// Exercise a local build or the deployed site, relying entirely on the visible UI.
import { chromium, firefox, webkit, expect } from '@playwright/test'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const base = new URL((process.argv[2] || 'http://127.0.0.1:5218/sky-relay/').replace(/\/?$/, '/'))
const name = process.env.RELAY_BROWSER || 'chromium'
const engine = { chromium, firefox, webkit }[name]
if (!engine) throw Error('RELAY_BROWSER must be chromium, firefox or webkit')
// Keep the bundled Firefox app-data directory separate from the desktop browser on macOS.
const home =
  engine === firefox && process.platform === 'darwin'
    ? await mkdtemp(join(tmpdir(), 'sky-relay-fx-'))
    : undefined
// Precreate the standard subdirectories. If macOS creates them inside
// this temporary home it protects them against deletion on browser exit.
if (home)
  for (const dir of ['Downloads', 'Library/Application Support', 'Library/Caches'])
    await mkdir(join(home, dir), { recursive: true, mode: 0o700 })
const cleanup = async () => {
  if (home) await rm(home, { recursive: true, force: true })
}
const browser = await engine
  .launch(
    engine === chromium
      ? {
          channel: process.env.CI ? undefined : 'chromium',
          args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
        }
      : home
        ? { env: { ...process.env, CFFIXED_USER_HOME: home } }
        : {},
  )
  .catch(async (error) => {
    await cleanup()
    throw error
  })
await mkdir('build', { recursive: true })
const errors = []
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
p.setDefaultTimeout(40_000)
p.on('pageerror', (e) => errors.push(e.message))
p.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
})
try {
  await p.goto(base.href)
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' })
  const choice = p.getByRole('combobox', { name: 'Choose leaderboard' })
  await choice.click()
  await expect(p.locator('select:visible')).toHaveCount(0)
  await p.getByRole('option', { name: 'Optimization' }).click()
  await expect(choice).toHaveText('Optimization')
  await p.locator('#watch').click()
  await p.waitForFunction(() => document.querySelector('dialog video')?.currentTime > 0)
  await p.keyboard.press('Escape')
  await p.locator('[data-open=play]').click()
  const frame = p.frameLocator('dialog iframe')
  await frame.locator('#hud .location').waitFor()
  await frame.locator('#loading').waitFor({ state: 'detached' })
  await p.locator('#dismiss').click()
  console.log('Home, custom selector, trailer and embedded game loaded from', base.href)
  await p.goto(new URL('play/', base).href)
  await p.locator('#hud .location').waitFor()
  await p.locator('#loading').waitFor({ state: 'detached' })
  await expect(p.locator('#hud .location')).toContainText('Sunrise Steps')
  expect(await p.evaluate(() => 'relay' in window)).toBe(false)
  await p.screenshot({ path: 'build/' + name + '-production.png' })
  // Hold forward and time four ordinary jumps against the in-game stopwatch.
  await p.keyboard.down('w')
  await p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const begin = performance.now()
        const schedule = [0.7, 1.54, 2.45, 3.38].flatMap((t) => [
          [t, true],
          [t + 0.46, false],
        ])
        const play = () => {
          const clock = document.querySelector('#clock b')?.textContent || '0:0'
          const [mins, secs] = clock.split(':').map(Number)
          const elapsed = 60 * mins + secs
          if (!document.querySelector('#reward').hidden) {
            resolve()
            return
          }
          if (elapsed > 8 || performance.now() - begin > 24000) {
            reject(new Error('Missed first delivery at ' + clock))
            return
          }
          while (schedule.length && elapsed >= schedule[0][0]) {
            const [, down] = schedule.shift()
            window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code: 'Space', key: ' ' }))
          }
          requestAnimationFrame(play)
        }
        play()
      }),
  )
  await p.keyboard.up('w')
  await expect(p.locator('#reward strong')).toContainText('Relay online')
  await expect(p.locator('#fork-left')).toBeVisible()
  await expect(p.locator('#fork-right')).toBeVisible()
  await p.locator('#reward [data-act="fastbuy"]').click()
  await p.locator('#reward [data-act="fastdeploy"]').click()
  await expect(p.locator('#rate')).not.toHaveText('+0/s')
  const rate = await p.locator('#rate').innerText()
  await p.screenshot({ path: 'build/' + name + '-production-fork.png' })
  await p.reload()
  await p.locator('#hud .location').waitFor()
  await p.locator('#loading').waitFor({ state: 'detached' })
  await expect(p.locator('#abilities [data-ability="double"]')).toHaveCount(1)
  await expect(p.locator('#rate')).toHaveText(rate)
  await p.keyboard.press('Escape')
  await p.locator('[data-act=settings]').click()
  const quality = p.getByRole('combobox', { name: 'Graphics' })
  await quality.click()
  await expect(p.locator('select:visible')).toHaveCount(0)
  await p.getByRole('option', { name: 'Low' }).click()
  await expect(quality).toHaveText('Low')
  await p.keyboard.press('Escape')
  expect(errors).toEqual([])
  console.log('First delivery, both fork markers, Double jump, Runner, save and Graphics verified.', rate)
} catch (e) {
  await p.screenshot({ path: 'build/' + name + '-production-failure.png' }).catch(() => {})
  console.error(errors)
  throw e
} finally {
  await browser.close()
  await cleanup()
}
