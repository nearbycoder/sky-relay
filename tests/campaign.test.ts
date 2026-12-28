import test from 'node:test'
import assert from 'node:assert/strict'
import { game, runOpening } from './harness'
import { go, suit } from './pilot'
import { population } from '../game/state'
import { decode, encode } from '../game/saves/codec'
import { ENDLESS } from '../worlds/routes'
import { junction } from '../worlds/topology'
import { ascension } from '../game/progression'
import type { Session } from '../game/session'

// Purchases can fail for insufficient funds. Retrying after each delivery
// models a simple player strategy without granting funds or skipping time.
function invest(g: Session, id: number) {
  const j = Math.floor(id / 10)
  const want = {
    ...suit(id + 1),
    memory: 1,
    hangar: Math.min(14, 2 * j),
    warehouse: j >= 2 ? 1 : 0,
    yield: Math.min(10, 1 + 2 * j),
    harvest: j + 1,
    capacitor: j,
    cargo: j,
    drive: j * 2,
  }
  const cap = [4, 8, 12, 22, 55, 150, 345, 500][j]
  if (!id) {
    assert.ok(g.purchase('double'))
    assert.ok(g.deploy(0))
    assert.ok(g.purchase('sprint'))
  }
  for (const [key, level] of Object.entries(want)) {
    while ((g.state.skills[key] || 0) < level) if (!g.purchase(key)) break
  }
  const count = Math.min(Math.ceil(cap / 6), cap - population(g.state))
  if (count > 0 && !g.deploy(id, 0, count)) g.deploy(id)
}

test('a blank campaign flows into Deep orbit without travel, granted currency, warps or retries', async () => {
  const g = await game(),
    s = g.state
  for (let crossing = 0; crossing < 48; crossing++) {
    const id = g.route.id
    assert.equal(junction(id), crossing)
    if (!crossing) assert.ok(runOpening(g))
    else {
      const out = go(g)
      assert.ok(out.success, g.route.name + ' · ' + JSON.stringify(out))
    }
    invest(g, id)
    const v = Array.from(g.p.slice(3, 6))
    assert.ok(g.continueJourney())
    assert.notEqual(s.route, id, 'gate after ' + id)
    assert.deepEqual(Array.from(g.p.slice(3, 6)), v)
    if (id % 10 === 9) assert.deepEqual(decode(g.core, encode(g.core, s)), s)
  }
  assert.equal(s.done, true)
  assert.ok(s.opened.includes(ENDLESS))
  assert.equal(s.route, ENDLESS)
  assert.ok(population(s) >= 300)
  assert.ok(ascension(g.core, s) > 0)
  assert.equal(s.falls, 0)
})
