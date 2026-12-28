import test from 'node:test'
import assert from 'node:assert/strict'
import { core, game, runOpening } from './harness'
import { dist, quantity } from '../engine/core'
import { getRoute } from '../worlds/routes'
import { twin, lane, adjacent, base } from '../worlds/topology'
import { idle } from '../game/session'
import { ascend, ascension, rekindle } from '../game/progression'
import { buildLimit } from '../game/infrastructure'
import { performanceFor, recallSeconds } from '../game/automation/network'

test('all 80 paths fit the same 49 junctions and include a hidden workshop', async () => {
  await core()
  let landings = 0
  for (let i = 0; i < 80; i++) {
    const r = getRoute(i),
      end = r.blocks[r.finish].at
    assert.ok(
      r.blocks.some((b) => b.tag === 'hollow'),
      r.name,
    )
    assert.ok(r.blocks.some((b) => b.kind === 'secret'))
    assert.equal(end[0], 0)
    assert.ok(end[2] < -20)
    if (lane(i)) {
      const p = getRoute(twin(i))
      assert.ok(dist(p.blocks[p.finish].at, end) < 0.001)
      assert.equal(Math.sign(r.blocks[1].at[0]), lane(i))
    }
    for (const next of adjacent(i, 1)) assert.ok(Math.abs(base(i) + end[1] - base(next)) < 0.001)
    for (let k = 1; k <= r.finish; k++) {
      const b = r.blocks[k]
      assert.ok(dist(b.at, r.blocks[k - 1].at) < 17)
      assert.ok(b.at.every(Number.isFinite))
      for (let j = k + 2; j <= r.finish; j++) {
        const other = r.blocks[j]
        assert.ok(
          Math.abs(b.at[0] - other.at[0]) >= (b.size[0] + other.size[0]) / 2 ||
            Math.abs(b.at[2] - other.at[2]) >= (b.size[1] + other.size[1]) / 2,
        )
      }
      landings++
    }
  }
  assert.ok(landings > 1000)
})
test('a clean crossing preserves momentum and accepts steering into either fork', async () => {
  for (const direction of [-1, 1]) {
    const g = await game()
    assert.ok(runOpening(g))
    const pos = g.position,
      velocity = [...g.p.slice(3, 6)]
    assert.equal(g.continueJourney(), true)
    assert.equal(g.result, null)
    assert.equal(g.state.route, 1)
    assert.deepEqual([...g.p.slice(3, 6)], velocity)
    assert.ok(g.position.every((v, i) => Math.abs(v + g.stream.shift[i] - pos[i]) < 1e-7))
    assert.deepEqual(g.state.opened.sort(), [0, 1, 2])
    for (let i = 0; i < 32; i++) g.tick({ ...idle(), x: direction })
    assert.equal(lane(g.state.route), direction)
    assert.equal(g.p[6], 1)
    assert.ok(g.receipt)
    assert.ok(g.deploy(0))
    const money = g.state.balances[0]
    for (let i = 0; i < 240; i++) g.tick(idle())
    assert.ok(g.state.balances[0] > money)
  }
})
test('a workshop grants a durable upgrade exactly once', async () => {
  const g = await game(),
    c = g.core.controls[17]
  const i = g.route.blocks.findIndex((b) => b.tag === 'hollow')
  g.p.set(g.route.blocks[i].at)
  g.p[6] = i + 1
  g.started = true
  for (let k = 0; k < 5; k++) g.tick(idle())
  assert.deepEqual(g.state.discoveries, [0])
  assert.equal(g.core.controls[17], c + 0.04)
  assert.equal(g.events.filter((e) => e.type === 'secret').length, 1)
})
test('Ascension, retained hardware, startup grants and higher prestige', async () => {
  const g = await game()
  assert.ok(runOpening(g))
  const s = g.state
  assert.equal(ascension(g.core, s), 0)
  s.peak = 6
  s.opened.push(10, 20, 30)
  s.skills = { archive: 1, boots: 1, headstart: 2, legacy: 1, air: 4 }
  s.discoveries = [1, 2]
  s.observatories = [1, 7]
  s.earned[0] = 6
  const amount = ascension(g.core, s)
  assert.ok(amount > 0)
  assert.ok(ascend(g.core, s))
  assert.equal(s.lines[0].fleet[0], 2)
  assert.deepEqual(s.discoveries, [1, 2])
  assert.deepEqual(s.observatories, [1, 7])
  assert.equal(s.skills.hook, 1)
  assert.equal(s.skills.flight, 1)
  assert.equal(s.skills.glide, 1)
  assert.ok(Math.abs(quantity(s.balances[4]) - amount) < 1e-6)
  assert.equal(s.skills.double, 1)
  assert.ok(!s.skills.air)
  assert.ok(Math.abs(quantity(s.balances[0]) - 900) < 1e-6)
  assert.equal(s.history.length, 1)
  assert.equal(s.variant, 1)
  assert.equal(rekindle(s), false)
  s.history.push(s.history[0], s.history[0])
  s.done = true
  assert.ok(rekindle(s))
  assert.equal(s.orbits, 1)
  assert.equal(s.skills.dash, 1)
  assert.ok(!s.lines[0])
  assert.deepEqual(s.observatories, [1, 7])
  assert.equal(s.skills.hook, 1)
  assert.equal(s.skills.flight, 1)
  assert.equal(s.skills.glide, 1)
})

test('a fall between recordings returns the pilot to a usable station', async () => {
  const g = await game()
  assert.ok(runOpening(g))
  assert.equal(g.continueJourney(), true)
  assert.equal(g.started, false)
  g.p[0] = -12
  g.p[1] = -7
  g.p[6] = 0
  for (let i = 0; i < 65; i++) g.tick(idle())
  assert.equal(g.state.falls, 1)
  assert.equal(g.state.route, 1)
  assert.equal(g.p[6], 1)
  assert.equal(g.position[0], 0)
  assert.ok(g.state.lines[0])
})

test('observatory rewards change movement, building and live courier schedules', async () => {
  const g = await game(),
    s = g.state
  assert.ok(runOpening(g))
  assert.ok(g.deploy(0))
  g.result = null
  s.skills = { double: 1, dash: 1, hook: 1, flight: 1, reverse: 1 }
  g.line.best.seconds = g.route.par + 0.5
  g.refresh()
  assert.equal(g.production.linked, 0)
  const limit = buildLimit(s)
  const recall = performanceFor(g.core, s, 0, g.line, 0).recall
  const before = g.core.controls[13]
  s.observatories = [0, 1, 2, 3, 4, 5, 6]
  g.refresh()
  assert.equal(g.production.linked, 1)
  assert.equal(buildLimit(s), limit + 2)
  assert.equal(performanceFor(g.core, s, 0, g.line, 0).recall, recall / 2)
  assert.equal(g.core.controls[13], before + 1)
  s.discoveries.push(60)
  assert.equal(recallSeconds(s), (recall * 0.94) / 2)
  assert.equal(performanceFor(g.core, s, 0, g.line, 0).recall, recallSeconds(s))
  assert.equal(recallSeconds(s, 7), (0.1 * 0.94) / 2)
  g.reset()
  g.p[6] = 0
  g.p[1] = 2
  g.p[9] = 1
  g.p[24] = 0.3
  const target = g.route.anchors.length
  g.route.anchors.push([0, 5, -4])
  g.tick({ ...idle(), grapple: true, reverse: true, z: -1 })
  g.route.anchors.splice(target, 1)
  assert.equal(g.p[16] & 272, 272)
  assert.equal(g.p[9], 0)
  assert.equal(g.p[24], g.core.controls[22])
  g.reset()
  g.p.set(g.route.pickups[0])
  g.p[6] = 0
  g.p[11] = 1
  g.tick({ ...idle(), z: -1 })
  assert.ok(g.collected.has(0))
  assert.equal(g.p[11], 0)
})
