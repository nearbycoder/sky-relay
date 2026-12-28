import test from 'node:test'
import assert from 'node:assert/strict'
import { core, game, runOpening } from './harness'
import { go } from './pilot'
import { Session } from '../game/session'
import { startMode, finishMode } from '../game/modes'
import { getRoute, ENDLESS } from '../worlds/routes'
import { ascend } from '../game/progression'
import { baysNeeded, construct, changeBuild, capacity } from '../game/infrastructure'
import { encode, decode } from '../game/saves/codec'

test('daily tours can be recorded and meet the throughput target with the supplied fleet', async () => {
  const c = await core()
  const days = Number(process.env.DAYS || 12)
  for (let i = 0; i < days; i++) {
    const start = Date.parse('2026-12-28T12:00Z') + i * 86400000
    const s = startMode('Daily Network', undefined, start),
      g = new Session(c, s)
    // Try a normal jump first, then glide on steep or winding descents.
    let out = go(g, undefined, false)
    if (!out.success) {
      g.reset()
      out = go(g)
    }
    assert.ok(out.success, s.day + ' · ' + getRoute(s.route).name + ' ' + JSON.stringify(out))
    assert.ok(g.deploy(s.route, 0, s.challenge.limit), s.day)
    assert.ok(finishMode(s, Date.now() + 1000), s.day)
    assert.deepEqual(decode(c, encode(c, s)), s)
  }
})

test('Endless ascension returns to the first orbit with a playable veteran kit', async () => {
  const c = await core(),
    s = startMode('Endless')
  s.earned[0] = s.peak = 8
  assert.ok(ascend(c, s))
  const g = new Session(c, decode(c, encode(c, s)))
  assert.equal(s.route, ENDLESS)
  assert.deepEqual(s.opened, [ENDLESS])
  assert.equal(g.route.id, ENDLESS)
  assert.equal(s.skills.flight, 1)
  assert.ok(s.skills.double)
  assert.equal(s.history.length, 1)
})

test('salvage preserves the capacity needed to load a deployed fleet', async () => {
  const g = await game(),
    s = g.state,
    c = g.core
  assert.ok(runOpening(g))
  s.opened.push(10)
  s.balances[2] = 6
  s.balances[0] = 6
  assert.ok(construct(c, s, 'hangar', 0))
  assert.ok(g.deploy(0, 0, capacity(s)))
  assert.equal(baysNeeded(s, s.works[0][0]), 40)
  assert.equal(changeBuild(c, s, 0, 'remove', 0), false)
  assert.deepEqual(decode(c, encode(c, s)), s)
  assert.ok(construct(c, s, 'hangar', 1))
  assert.equal(changeBuild(c, s, 0, 'remove', 0), true)
  assert.deepEqual(decode(c, encode(c, s)), s)
})
