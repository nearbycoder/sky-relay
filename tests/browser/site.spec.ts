import { test, expect, type Page } from '@playwright/test'

async function ready(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
  })
  await page.goto('/')
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' })
  return errors
}
test('site gallery, movement clips, 3D crew and a real Blood production preview', async ({ page: p }) => {
  const errors = await ready(p)
  await p.locator('[data-slide="1"]').click()
  await expect(p.locator('#thumbnails button').nth(1)).toHaveAttribute('aria-pressed', 'true')
  await p.locator('#watch').click()
  const movie = p.locator('dialog video')
  await expect(movie).toBeVisible()
  await p.waitForFunction(() => (document.querySelector('dialog video') as HTMLVideoElement).currentTime > 0)
  await p.keyboard.press('Escape')
  await p.locator('#nav [href="#gameplay"]').click()
  await p.locator('#moves button').nth(2).click()
  await expect(p.locator('#move-video')).toHaveAttribute('src', /hook\.(?:mp4|webm)$/)
  await p.locator('#motion').click()
  await expect(p.locator('#motion')).toHaveAttribute('aria-label', 'Play demonstration')
  await p.locator('#places button').nth(4).click()
  await p.locator('[data-open=gallery]').first().click()
  await expect(p.locator('#slide-name')).toHaveText('Fractured Isles')
  await p.keyboard.press('ArrowRight')
  await expect(p.locator('#slide-name')).toHaveText('Gravity Works')
  await p.locator('#dismiss').click()
  await p.locator('[data-open=tour]').click()
  await expect(movie).toHaveAttribute('src', /tour\.(?:mp4|webm)$/)
  await p.locator('#dismiss').click()
  await p.locator('#profiles button').nth(6).click()
  await expect(p.locator('#turntable canvas')).toBeVisible()
  await expect(p.locator('#description h3')).toHaveText('Synchronizer')
  await p.locator('#cycle button').first().scrollIntoViewIfNeeded()
  await expect(p.locator('#count')).toHaveText('8')
  await expect(p.locator('#lap')).toHaveText('4.20 s per run')
  await expect(p.locator('#income')).toHaveText('27.14')
  await p.locator('#cycle button').last().click()
  await expect(p.locator('#lap')).toHaveText('3.01 s per run')
  expect(Number(await p.locator('#income').innerText())).toBeGreaterThan(34)
  await p.locator('#fleet').press('End')
  await expect(p.locator('#count')).toHaveText('9,999')
  await p.locator('#fleet').press('Home')
  await expect(p.locator('#income')).toHaveText('0')
  expect(errors).toEqual([])
})

test('the trailer, tour and every movement preview play without an H.264 decoder', async ({ page: p }) => {
  const mediaRequests = new Set<string>()
  p.on('request', (r) => {
    const name = new URL(r.url()).pathname.split('/').pop() || ''
    if (/\.(mp4|webm)$/.test(name)) mediaRequests.add(name)
  })
  await p.addInitScript(() => {
    const canPlay = HTMLMediaElement.prototype.canPlayType
    HTMLMediaElement.prototype.canPlayType = function (type) {
      return type.startsWith('video/mp4') ? '' : canPlay.call(this, type)
    }
  })
  const errors = await ready(p)
  for (const kind of ['trailer', 'tour']) {
    await p.locator(kind === 'trailer' ? '#watch' : '[data-open=tour]').click()
    const movie = p.locator('dialog video')
    await expect(movie).toHaveAttribute('src', new RegExp(kind + '\\.webm$'))
    await p.waitForFunction(
      () => (document.querySelector('dialog video') as HTMLVideoElement)?.currentTime > 0,
    )
    await p.locator('#dismiss').click()
  }
  await p.locator('#move-video').scrollIntoViewIfNeeded()
  for (const i of [0, 1, 2, 3]) {
    await p.locator('#moves button').nth(i).click()
    await p.waitForFunction(() => {
      const clip = document.querySelector<HTMLVideoElement>('#move-video')!
      return clip.currentSrc === clip.src && clip.currentSrc.endsWith('.webm') && clip.currentTime > 0
    })
  }
  expect([...mediaRequests].sort()).toEqual([
    'dash.webm',
    'double.webm',
    'glide.webm',
    'hook.webm',
    'tour.webm',
    'trailer.webm',
  ])
  expect(errors).toEqual([])
})
test('custom listbox supports keyboard, typeahead and pointer dismissal', async ({ page: p }) => {
  const errors = await ready(p)
  const choice = p.getByRole('combobox', { name: 'Choose leaderboard' })
  await choice.click()
  await expect(p.getByRole('option')).toHaveCount(4)
  await expect(p.locator('select:visible')).toHaveCount(0)
  await p.keyboard.press('ArrowDown')
  await expect(p.locator('.choice-popup .highlight')).toHaveText('Speedrun')
  await p.keyboard.press('Escape')
  await expect(choice).toHaveText('Daily Network')
  await choice.press('Enter')
  await p.keyboard.press('o')
  await p.keyboard.press('Enter')
  await expect(choice).toHaveText('Optimization')
  await choice.click()
  await p.getByRole('option', { name: 'Minimalist' }).click()
  await expect(choice).toHaveText('Minimalist')
  await choice.click()
  await p.locator('#community h2').click()
  await expect(p.getByRole('listbox')).toHaveCount(0)
  await expect(choice).toHaveText('Minimalist')
  expect(errors).toEqual([])
})
test('the embedded game and daily link open working journeys in separate slots', async ({ page: p }) => {
  const errors = await ready(p)
  await p.locator('[data-open=play]').click()
  const frame = p.frameLocator('dialog iframe')
  await expect(frame.locator('#hud .location')).toBeVisible()
  await expect(frame.locator('#loading')).toHaveCount(0)
  await p.locator('#dismiss').click()
  await p.getByRole('link', { name: 'Play Daily' }).click()
  await p.waitForFunction(() => window.relay?.g.state.mode === 'Daily Network')
  await p.keyboard.press('Escape')
  await p.locator('[data-act=saves]').click()
  await expect(p.locator('.slotgrid .save-card').nth(0)).toContainText('Campaign')
  await expect(p.locator('.slotgrid .save-card').nth(1)).toContainText('Daily Network')
  await p.locator('[data-act="slot:1"]').click()
  await expect(p.locator('#hud .location')).toContainText('Sunrise Steps')
  expect(errors).toEqual([])
})
test('mobile layout, navigation, fleet and custom list stay inside the screen', async ({ page: p }) => {
  const errors = await ready(p)
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [744, 1133],
    [844, 390],
    [1024, 820],
    [1366, 768],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height })
    expect(
      await p.evaluate(() => {
        return [
          '.nav-ctas',
          '.hero-core',
          '.hero-ctas',
          '#profiles',
          '#cycle',
          '#fleet',
          '.experiment',
          '.diagram',
          '.board',
        ].filter((selector) => {
          const e = document.querySelector(selector)!,
            r = e.getBoundingClientRect()
          return r.left < 0 || r.right > innerWidth + 1
        })
      }),
    ).toEqual([])
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('#burger').click()
  await p.locator('#nav [href="#community"]').click()
  await expect(p.locator('#burger')).toHaveAttribute('aria-expanded', 'false')
  await p.locator('.choice').click()
  const r = await p.getByRole('listbox').boundingBox()
  expect(r!.x + r!.width).toBeLessThanOrEqual(390)
  expect(r!.y + r!.height).toBeLessThanOrEqual(844)
  expect(errors).toEqual([])
})
