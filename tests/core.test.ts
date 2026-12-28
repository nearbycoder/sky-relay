import test from 'node:test'
import assert from 'node:assert/strict'
import { core, game, runOpening } from './harness'
import { fmtTime, format, log, ZERO, quantity } from '../engine/core'
import { idle } from '../game/session'

test('complete a route, purchase double jump, automate and take a faster path', async () => {
  const g = await game()
  assert.ok(runOpening(g))
  assert.equal(g.result!.run.charges, 3)
  assert.equal(g.line.best.shortcut, false)
  assert.equal(g.purchase('double'), true)
  assert.equal(g.purchase('double'), false)
  assert.equal(g.deploy(0), true)
  const before = g.state.rates[0]
  const bank = g.state.balances[0]
  const previous = g.line.best.seconds
  assert.ok(quantity(before) > 1)
  g.accrue(12)
  assert.ok(Math.abs(quantity(g.state.balances[0]) - quantity(bank) - 12 * quantity(before)) < 1e-8)
  g.reset()
  assert.ok(runOpening(g, true))
  assert.ok(g.line.best.shortcut)
  assert.ok(g.line.best.seconds < previous)
  assert.ok(g.result!.improvement > 0.2)
  assert.ok(g.state.rates[0] > before)
  assert.equal(g.line.previous!.seconds, previous)
  assert.equal(g.line.fleet[0], 1)
  g.reset()
  assert.ok(runOpening(g))
  assert.ok(g.line.best.shortcut, 'slower route must not replace a productive one')
})
test('huge balances, exact spending and notation', async () => {
  const c = await core()
  assert.equal(format(log(1350)), '1.35K')
  assert.equal(format(4000, 'Engineering'), '10e3999')
  assert.equal(format(4000, 'Scientific'), '1e4000')
  assert.equal(c.subtract(2001, 2001), ZERO)
  assert.ok(Math.abs(c.subtract(c.add(612.2, 612.2), 612.2) - 612.2) < 1e-10)
  assert.equal(format(ZERO), '0')
  assert.equal(fmtTime(59.999), '01:00.00')
})
test('no ability leaks after restart or fall', async () => {
  const g = await game(),
    i = idle()
  i.z = -1
  for (let n = 0; n < 390; n++) g.tick(i)
  assert.ok(g.state.falls >= 1)
  assert.equal(g.state.balances[0], ZERO)
  g.reset()
  assert.equal(g.p[6], 1)
  assert.equal(g.elapsed, 0)
  assert.equal(g.path.length, 0)
  assert.equal(g.deploy(0), false)
})
test('buffer and coyote time permit a late jump and exactly one extra jump', async () => {
  const g = await game(),
    i = idle()
  i.z = -1
  while (g.p[6] > 0) g.tick(i)
  for (let n = 0; n < 7; n++) g.tick(i)
  i.held = i.press = true
  g.tick(i)
  assert.ok(g.p[4] > 8)
  for (let n = 0; n < 20; n++) g.tick({ ...i, press: false })
  const vy = g.p[4]
  g.tick(i)
  assert.ok(g.p[4] < vy)
  g.state.skills.double = 1
  g.refresh()
  g.tick(i)
  assert.ok(g.p[4] > 9)
  assert.equal(g.p[9], 1)
})
test('a replay cannot teleport, change duration or contain non-finite positions', async () => {
  const g = await game()
  runOpening(g)
  const { path, seconds } = g.line.best
  assert.equal(g.core.validate(path, g.finish, seconds), 0)
  assert.notEqual(g.core.validate(path, g.finish, seconds * 0.6), 0)
  for (const v of [400, Infinity, -Infinity, NaN]) {
    const edit = [...path]
    edit[26] = v
    assert.notEqual(g.core.validate(edit, g.finish, seconds), 0)
  }
})
test('earnings are equivalent across group sizes and tick rates', async () => {
  const c = await core()
  const small = c.rate(1, 2.5, 11.81),
    large = c.rate(10000, 2.5, 11.81)
  assert.ok(Math.abs(large - small - 4) < 1e-9)
  const a = Array(5).fill(ZERO),
    b = [...a],
    rates = [small, large, ZERO, 4000, ZERO]
  for (let n = 0; n < 3600; n++) c.accrue(a, rates, 0.1)
  c.accrue(b, rates, 360)
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-8)
})

test('a deliberate press and release clears the first four gaps across variable frame rates', async () => {
  const g = await game()
  // Simulate one gamepad reading per frame. At >120 Hz a button edge
  // may span several frames before the next simulation tick consumes it.
  for (const hz of [8, 10, 12, 15, 16, 20, 25, 30, 45, 60, 90, 120, 144, 240]) {
    for (let seed = 0; seed < 40; seed++) {
      g.reset()
      let acc = seed / 40 / 120,
        pressed = false,
        queued = false,
        random = seed + 500
      for (let tick = 0; tick < 960 && !g.result && !g.fallen;) {
        const tile = g.p[6],
          prev = pressed
        if (!tile && g.p[4] < 0) pressed = false
        if (tile > 0) pressed = tile < 5 && g.p[2] < [-99, -3.45, -9.4, -16.15, -22.66][tile]
        queued ||= pressed && !prev
        const input = { ...idle(), z: -1, held: pressed, press: queued }
        random = (random * 16807) % 2147483647
        acc += Math.min(0.12, (seed > 0 ? 0.5 + random / 2147483647 : 1) / hz)
        while (acc >= 1 / 120 && !g.result && !g.fallen) {
          g.tick(input)
          queued = false
          input.press = false
          acc -= 1 / 120
          tick++
        }
      }
      assert.ok(g.result, 'failed a crossing at ' + hz + ' Hz with jitter seed ' + seed)
      g.events.length = 0
    }
  }
})
