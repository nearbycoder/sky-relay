import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP } from '../engine/core'
import { idle } from '../game/session'
import { construct } from '../game/infrastructure'
import { core, game, runOpening } from './harness'

test('a short running jump can catch the lip of the first deck with a boot', async () => {
  const g = await game()
  // The old foot point crossed 19 cm short. The boot is already over the rim.
  for (let tick = 0; tick < 167; tick++)
    g.tick({ ...idle(), z: -1, press: tick === 33, held: tick >= 33 && tick < 88 })
  assert.equal(g.p[6], 2)
  assert.equal(g.p[1], g.route.blocks[1].at[1])
  assert.equal(g.state.falls, 0)
})

test('a walking miss stays outside the next deck instead of passing through its front face', async () => {
  const g = await game()
  const b = g.route.blocks[1]
  const face = b.at[2] + b.size[1] / 2
  for (let tick = 0; tick < 300 && !g.fallen; tick++) {
    g.tick({ ...idle(), z: -1 })
    if (g.p[1] > -1.8) assert.ok(g.p[2] > face, 'entered the first deck below the top')
    assert.notEqual(g.p[6], 2, 'walking cannot clear the gap')
  }
  assert.ok(g.fallen)
})

test('feet, fast dives and moving surfaces meet at the same instant in all three axes', async () => {
  const c = await core()
  function drop(player: number[], shift = [0, 0, 0]) {
    c.player.fill(0)
    c.player.set(player)
    c.tiles.set([...shift, 2, 2, ...shift, 0, 0, 0, 1])
    c.step(1)
    return c.player[6]
  }
  assert.equal(drop([2.31, 0.1, 0, 0, -40, 0]), 1, 'one boot overlaps the side')
  assert.equal(drop([0, 0.02, 2.41, 0, -10, -7.2]), 1, 'toe enters the lip just after crossing')
  assert.equal(drop([-2.34, 0.02, 0, 0, -10, 0], [0.05, 0, 0]), 1, 'receding lift')
  assert.equal(drop([0, 0.02, -2.34, 0, -10, 0], [0, 0, 0.05]), 1, 'receding lift on Z')
  assert.equal(drop([0, 0.004, 0, 0, 0.5, 0], [0, 0.02, 0]), 1, 'rising lift overtakes feet')
  assert.equal(c.player[1], 0.02)
  assert.equal(c.player[4], 0)
  assert.equal(drop([2.55, 0.02, 0, 0, -10, 0]), 0, 'clear miss')
  assert.equal(drop([0, -0.35, 0, 0, -9, 0]), 0, 'already below')
  assert.equal(drop([0, -0.02, 0, 0, 8, 0]), 0, 'jumping from underneath')
  assert.equal(drop([0, 0.01, 0, 0, -0.8, 0], [0, -0.02, 0]), 0, 'descending lift moving away')
})

test('adjacent decks hand off support without a midair tick or lingering at an empty edge', async () => {
  const c = await core()
  c.controls[16] = 24
  c.tiles.set([0, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 1, 4, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 1])
  c.player.set([1.98, 0, 0, 7.2, 0, 0, 1])
  for (let i = 0; i < 50; i++) {
    c.step(2)
    assert.ok(c.player[6])
    assert.equal(c.player[1], 0)
  }
  assert.equal(c.player[6], 2)
  c.tiles[23] = 0
  c.step(2)
  assert.equal(c.player[6], 0, 'a vanished phase deck releases immediately')
  assert.ok(c.player[1] < 0)
})

test('both sides of the starting island support a walk off the metal deck and back', async () => {
  const g = await game()
  for (const x of [-1, 1]) {
    g.reset()
    for (let i = 0; i < 108; i++) g.tick({ ...idle(), x })
    for (let i = 0; i < 100; i++) g.tick(idle())
    assert.ok(Math.abs(g.p[0]) > 6.5)
    assert.equal(g.p[6], g.stream.deckCount + 1)
    assert.equal(g.p[1], g.stream.land.start.at[1])
    assert.equal(g.p[19], g.p[1])
    for (let i = 0; i < 48; i++) g.tick({ ...idle(), x: -x })
    assert.equal(g.p[6], 1)
    assert.equal(g.p[1], 0)
    assert.equal(g.state.falls, 0)
  }
})

test('adding a bridge preserves footing on the grass and lets unupgraded boots walk across', async () => {
  const g = await game()
  for (let i = 0; i < 108; i++) g.tick({ ...idle(), x: 1 })
  for (let i = 0; i < 80; i++) g.tick(idle())
  const before = g.position,
    support = g.p[6]
  g.state.balances[0] = 3
  assert.ok(construct(g.core, g.state, 'bridge', 0))
  g.refit()
  g.tick(idle())
  assert.equal(g.p[6], support + 1)
  assert.deepEqual(g.position, before)
  g.reset()
  assert.equal(g.core.controls[18], 0)
  let crossed = false
  for (let i = 0; i < 175; i++) {
    g.tick({ ...idle(), z: -1 })
    crossed ||= g.route.blocks[g.p[6] - 1]?.kind === 'build'
  }
  assert.ok(crossed)
  assert.equal(g.p[6], 2)
  assert.equal(g.state.falls, 0)
})

test('an island keeps its surface after crossing a station and has no invisible corners', async () => {
  const g = await game()
  const plan = g.stream.land
  assert.ok(runOpening(g))
  assert.ok(g.continueJourney())
  assert.equal(g.stream.land, plan)
  // Move across the new deck and onto the strip of turf beyond the metal.
  for (let i = 0; i < 104; i++) g.tick({ ...idle(), x: -1 })
  for (let i = 0; i < 80; i++) g.tick(idle())
  assert.equal(g.p[6], g.stream.deckCount + 2)
  assert.ok(Math.abs(g.p[1] + g.stream.shift[1] - plan.finish.at[1]) < 0.0001)
  assert.equal(g.state.falls, 0)
  // Outside the oval but inside the rectangular bounds.
  g.p.set([-7.2, 0, 4.7, 0, -10, 0, 0])
  for (let i = 0; i < 40; i++) g.tick(idle())
  assert.equal(g.p[6], 0)
  assert.ok(g.p[1] < -1)
})

test('the two wind farm islands support a landing while the submerged foundation stays out of play', async () => {
  const g = await game()
  for (const island of g.stream.land.outposts) {
    g.reset()
    const [x, y, z] = island.at
    g.p.set([x, y + 0.08, z, 0, -22, 0, 0])
    g.tick(idle())
    if (y < g.stream.land.waterline!) {
      assert.equal(g.p[6], 0)
    } else {
      assert.ok(g.p[6] > g.stream.deckCount)
      assert.equal(g.p[1], y)
      assert.equal(g.p[19], y)
    }
  }
})

test('the pad rim catches feet but the empty corners let a jump reach a lower deck', async () => {
  const c = await core()
  c.controls[16] = 24
  for (const kind of [1, 3]) {
    c.tiles.set([0, 0, 0, 2, 2, 0, 0, 0, kind, 0, 0, 1, 0, -2, 0, 4, 4, 0, 0, 0, 0, 0, 0, 1])
    c.player.fill(0)
    c.player.set([1.96, 0.08, 1.96, 0, -20, 0])
    for (let i = 0; i < 15; i++) c.step(2)
    assert.equal(c.player[6], 2)
    assert.equal(c.player[1], -2)
    c.player.set([2.28, 0.08, 0, 0, -20, 0, 0])
    c.step(2)
    assert.equal(kind === 3 ? c.player[38] : c.player[6], 1)
  }
})

test('catching a moving edge inherits the remainder of the step and stays supported', async () => {
  const c = await core()
  c.controls[16] = 24
  c.player.set([-2.34, 0.015, 0, 0, -12, 0])
  for (let i = 1; i <= 240; i++) {
    c.tiles.set([i * 0.05, i * 0.02, 0, 2, 2, 0.05, 0.02, 0, 0, 0, 0, 1])
    c.step(1)
    assert.equal(c.player[6], 1)
    assert.ok(Math.abs(c.player[0] - c.tiles[0]) <= 2.36)
    assert.equal(c.player[1], c.tiles[1])
  }
})

test('a deep landing stays live below the usual respawn height, including a lateral approach', async () => {
  const g = await game()
  g.state.opened.push(30)
  assert.ok(g.travel(30))
  const [x, y, z] = g.finish
  assert.ok(y < -6.5)
  for (const moving of [false, true]) {
    g.reset()
    g.p.set([x + (moving ? 5.15 : 0), -6.4, z, moving ? -9 : 0, -20, 0, 0])
    for (let i = 0; i < 20 && !g.p[6] && !g.fallen; i++) g.tick({ ...idle(), x: moving ? -1 : 0 })
    assert.equal(g.fallen, 0)
    assert.equal(g.p[6], g.route.finish + 1)
    assert.equal(g.p[1], y)
  }
})

test('fast descents land at the centre and all four edges of every active campaign platform', async () => {
  const g = await game()
  const { core: c, stream, p } = g
  g.state.mode = 'Sandbox'
  for (let id = 0; id < 80; id++) {
    assert.ok(g.travel(id))
    for (const t of [0, 0.76, 1.25, 2.67]) {
      stream.tick(t, false, true)
      stream.tick(t + STEP, false)
      for (const [index, b] of g.route.blocks.entries()) {
        const i = index * 12
        if (!c.tiles[i + 11]) continue
        const [x, y, z, w, d, dx, dy, dz] = c.tiles.subarray(i, i + 8)
        for (const [ox, oz] of [
          [0, 0],
          [w - 0.01, 0],
          [0.01 - w, 0],
          [0, d - 0.01],
          [0, 0.01 - d],
        ]) {
          // Aim at the moving surface half way through a near-terminal-speed step.
          p.fill(0)
          p.set([x + ox - dx * 0.5, y + 0.15 - dy * 0.5, z + oz - dz * 0.5, 0, -39, 0])
          c.step(stream.count)
          assert.ok(
            (p[6] || p[38]) && p[1] >= y - 0.00001,
            `${g.route.name} · ${b.kind} ${index} at ${t}s · offset ${ox}, ${oz}`,
          )
        }
      }
    }
  }
})
