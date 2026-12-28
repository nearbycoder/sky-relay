import test from 'node:test'
import assert from 'node:assert/strict'
import { core } from './harness'
import { decode, encode } from '../game/saves/codec'
import { Session, idle } from '../game/session'
import { newGame } from '../game/state'
import { go, suit, waypoints } from './pilot'
import type { Core } from '../engine/core'

function start(c: Core, id: number, skills = suit(id)) {
  const s = newGame()
  s.route = id
  s.opened = waypoints(id + 1).map((n) => n - 1)
  s.skills = skills
  return new Session(c, s)
}

test('a player can finish every recording with ordinary directional input and jumps', async () => {
  const c = await core()
  for (let i = 0; i < Number(process.env.PHASES || 2); i++)
    for (let id = 0; id < 80; id++) {
      const g = start(c, id)
      for (let k = 0; k < 61 * i; k++) g.tick(idle())
      const result = go(g)
      assert.ok(result.success, `${id} ${g.route.name} · delay ${61 * i} · ${JSON.stringify(result)}`)
      const run = g.line.best
      assert.equal(c.validate(run.path, g.finish, run.seconds), 0)
    }
})

test('all 80 secret workshops can be reached by walking and jumping from the main path', async () => {
  const c = await core()
  for (let id = 0; id < 80; id++) {
    const g = start(c, id, id === 0 ? { double: 1 } : suit(id)),
      b = g.route.blocks
    const cache = b.findIndex((t) => t.kind === 'secret')
    const mid = id === 0 ? 2 : Math.floor(g.route.finish * 0.54)
    const result = go(g, [
      ...waypoints(mid),
      cache,
      ...b.flatMap((v, i) => (v.tag === 'trail' || v.tag === 'hollow' ? [i] : [])),
    ])
    assert.deepEqual(g.state.discoveries, [id], `${id} ${g.route.name} · ${JSON.stringify(result)}`)
    assert.deepEqual(g.state.secrets, [id])
  }
})

test('all eight observatories grant hardware and launch back to the main switch, even with upgrades', async () => {
  const c = await core()
  for (let id = 9; id < 80; id += 10)
    for (let phase = 0; phase < Number(process.env.PHASES || 2); phase++) {
      const g = start(c, id),
        r = g.route,
        b = r.blocks,
        s = g.state
      for (let k = 0; k < 91 * phase; k++) g.tick(idle())
      const cache = b.findIndex((t) => t.kind === 'secret')
      const trail = b.flatMap((v, i) =>
        ['trail', 'hollow', 'ascent', 'observatory'].includes(v.tag || '') ? [i] : [],
      )
      const climb = go(g, [...waypoints(Math.floor(r.finish * 0.54)), cache, ...trail])
      const name = r.name + ' · ' + phase
      assert.deepEqual(s.observatories, [r.sector], name + ' ' + JSON.stringify(climb))
      assert.deepEqual(s.discoveries, [id])
      if (phase % 2) {
        s.variant = 2
        Object.assign(s.skills, { rebound: 6, feather: 6, glide: 1, loft: 5 })
        g.refresh()
      }
      for (let k = 0; k < 130 && !g.p[36]; k++) g.tick({ ...idle(), x: -1 })
      assert.ok(g.p[36] > 0, name + ' missed the return pad')
      for (let k = 0; k < 610 && !g.p[6] && !g.fallen; k++) g.tick({ ...idle(), held: true })
      assert.equal(b[g.p[6] - 1]?.kind, 'plate', name + ' missed the signed return')
      assert.ok(g.switched)
      assert.equal(s.falls, 0)
      assert.deepEqual(decode(c, encode(c, s)).observatories, [r.sector])
    }
})
