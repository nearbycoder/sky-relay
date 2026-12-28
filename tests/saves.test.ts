import test from 'node:test'
import assert from 'node:assert/strict'
import { core, game, runOpening } from './harness'
import { log, quantity } from '../engine/core'
import { decode, encode, FORMAT } from '../game/saves/codec'
import { offlineLimit, catchUp } from '../game/saves/offline'
import { construct, blueprint, install, changeBuild } from '../game/infrastructure'
import { orderAt, branch, schedule, nudge } from '../game/automation/editor'
import { startMode, parseChallenge, challengeCode, finishMode } from '../game/modes'
import { newGame } from '../game/state'

test('integrity check, round trip and semantic validation of imports', async () => {
  const g = await game(),
    s = g.state,
    c = g.core
  assert.ok(runOpening(g))
  assert.ok(g.deploy(0))
  s.balances[0] = 6
  assert.ok(construct(c, s, 'bridge', 0))
  assert.ok(orderAt(s.lines[0], 12, 'Hold', 1.25))
  g.refresh()
  const json = encode(c, s),
    saved = decode(c, json)
  assert.deepEqual(saved, s)
  assert.throws(() => decode(c, json.replace('Campaign', 'Sandbox')), /checksum/)
  assert.throws(() => decode(c, json.slice(0, -5)), /incomplete/)
  for (const key of ['flag', 'motion', 'fleet', 'branch', 'upgrade', 'keys']) {
    const copy = structuredClone(s)
    if (key === 'flag') copy.lines[0].best.flags = 1024
    if (key === 'motion') copy.lines[0].best.path[23] = 500
    if (key === 'fleet') copy.lines[0].fleet[0] = -100
    if (key === 'branch') copy.lines[0].to = 0
    if (key === 'upgrade') copy.skills.double = 27
    if (key === 'keys') copy.skills['constructor' as string] = 1
    assert.throws(() => decode(c, encode(c, copy)), key)
  }
  assert.equal(c.checksum('Wikipedia'), '11e60398')
  assert.ok(c.checksum('a'.repeat(160000)) !== c.checksum('a'.repeat(160001)))
})
test('version 1 linear balances migrate into the log wallet', async () => {
  const c = await core()
  const data = { version: 1, energy: 250, mode: 'Campaign' }
  const json = JSON.stringify({
    format: FORMAT,
    version: 1,
    checksum: c.checksum(JSON.stringify(data)),
    data,
  })
  const s = decode(c, json)
  assert.equal(s.version, 2)
  assert.ok(Math.abs(quantity(s.balances[0]) - 250) < 1e-7)
})
test('offline generation is capped once and clock reversal never credits funds', async () => {
  const g = await game()
  runOpening(g)
  g.deploy(0)
  const s = g.state,
    c = g.core
  const before = quantity(s.balances[0]),
    rate = quantity(s.rates[0])
  const now = s.saved + 60 * 3600 * 1000
  const report = catchUp(c, s, now)!
  assert.equal(report.paid, 8 * 3600)
  assert.ok(Math.abs(quantity(s.balances[0]) - (before + rate * report.paid)) < 1e-6)
  const measured = s.balances[0]
  assert.equal(catchUp(c, s, now), undefined)
  assert.equal(catchUp(c, s, now - 5000), undefined)
  assert.equal(s.balances[0], measured)
  s.skills.afterhours = 8
  s.discoveries.push(51)
  assert.equal(offlineLimit(c, s), 25 * 3600)
  s.mode = 'Speedrun'
  assert.equal(offlineLimit(c, s), 0)
})
test('blueprints are atomic and account for grades, relocation and refunds', async () => {
  const c = await core(),
    s = newGame()
  s.balances[0] = log(1000)
  assert.ok(construct(c, s, 'bridge', 0))
  assert.ok(changeBuild(c, s, 0, 'grade', 0))
  assert.ok(changeBuild(c, s, 0, 'relocate', 2))
  const design = blueprint(s),
    target = newGame()
  target.balances[0] = log(400)
  assert.equal(install(c, target, design), false)
  assert.deepEqual(target.works, {})
  assert.equal(target.balances[0], log(400))
  target.balances[0] = log(1000)
  assert.ok(install(c, target, design))
  assert.deepEqual(target.works, s.works)
  assert.equal(install(c, target, design), false)
  assert.ok(changeBuild(c, target, 0, 'remove', 0))
  assert.ok(Math.abs(quantity(target.balances[0]) - 977.5) < 1e-6)
})
test('courier orders, bounded spatial edits and cycle-free transfers', async () => {
  const g = await game()
  runOpening(g)
  g.deploy(0)
  const l = g.line,
    s = g.state
  assert.ok(orderAt(l, 16, 'Hold', 2))
  assert.ok(Math.abs(schedule(s, l).seconds - l.best.seconds - 2) < 1e-8)
  assert.ok(orderAt(l, 16, 'Boost', 2))
  assert.ok(schedule(s, l).seconds < l.best.seconds)
  assert.equal(nudge(g.core, 0, l, 0, 0, 0.2), false)
  assert.ok(nudge(g.core, 0, l, 19, 0, 0.2))
  s.lines[1] = structuredClone(l)
  s.lines[2] = structuredClone(l)
  assert.ok(branch(s, 0, 1, 0.2, 0))
  assert.ok(branch(s, 1, 2, 0.5, 0))
  assert.equal(branch(s, 2, 0, 0.5, 0), false)
  assert.equal(branch(s, 0, 0, 0.4, 10), false)
})
test('daily, custom and timed rules are deterministic and portable', async () => {
  const c = await core(),
    day = Date.parse('2026-12-28T00:22:00Z')
  const a = startMode('Daily Network', undefined, day),
    b = startMode('Daily Network', undefined, day + 650000)
  assert.equal(a.route, b.route)
  assert.deepEqual(a.challenge, b.challenge)
  assert.deepEqual(decode(c, encode(c, a)), a)
  const opts = parseChallenge('316-1-200-400-12')!
  assert.equal(challengeCode(opts), '316-1-200-400-12')
  assert.equal(parseChallenge('1-900-1-1-1'), null)
  const custom = startMode('Custom', opts)
  assert.deepEqual(decode(c, encode(c, custom)), custom)
  const s = startMode('Optimization')
  s.startedAt = day
  s.earned[0] = log(100000)
  assert.equal(finishMode(s, day + 200000), false)
  assert.ok(finishMode(s, day + 300000))
  assert.equal(s.score, 5)
  assert.equal(finishMode(s, day + 400000), false)
})
