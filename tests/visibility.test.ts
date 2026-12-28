import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Sightline } from '../engine/rendering/sight'
import { courierPose, densityFor } from '../engine/rendering/courier'
import { performanceFor } from '../game/automation/network'
import { game, runOpening } from './harness'

test('incoming couriers clear the lens and the pilot on both sides of a busy junction', async () => {
  const g = await game()
  assert.ok(runOpening(g))
  const line = g.state.lines[0]
  line.fleet.fill(2000)
  const sight = new Sightline(),
    cam = new T.PerspectiveCamera(57, 1.6, 0.08, 300)
  const finish = new T.Vector3(...g.finish)
  const start = finish.clone().negate()
  const offset = start.toArray()
  const object = new T.Object3D()
  const position = new T.Vector3()
  const aim = new T.Vector3(0, 1.12, 0)
  let cut = 0,
    visible = 0
  const routes = line.fleet.map((_, type) => ({ type, ...performanceFor(g.core, g.state, 0, line, type) }))
  for (let i = 0; i < 24; i++) {
    const yaw = (i * Math.PI) / 12
    cam.position.set(6 * Math.sin(yaw), 4, 6 * Math.cos(yaw))
    cam.lookAt(0, 2, -1)
    sight.aim(cam, aim)
    for (const route of routes) {
      for (let n = 0; n < 2000; n += 20) {
        courierPose(g.core, route, n, 2000, densityFor(line), i / 12, object)
        position.copy(object.position).add(start)
        const scale = sight.traffic(object.position, offset)
        assert.ok(scale >= 0 && scale <= 1)
        assert.ok(Math.abs(sight.traffic(position, [0, 0, 0]) - scale) < 1e-8)
        if (position.distanceTo(cam.position) < 2.8 || position.distanceTo(aim) < 0.5) {
          assert.equal(scale, 0)
          cut++
        }
        if (scale === 1) visible++
      }
    }
  }
  assert.ok(cut > 20)
  assert.ok(visible > 12000)
})
