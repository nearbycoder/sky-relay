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

test('waterfalls and spray clear the pilot without changing distant water after a world shift', () => {
  const sight = new Sightline()
  const camera = new T.PerspectiveCamera()
  camera.position.set(0, 3, 7)
  const stage = new T.Group(),
    island = new T.Group()
  stage.add(island)
  const create = (x: number) => {
    const water = new T.Mesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.87 }),
    )
    water.scale.set(5, 34, 1)
    water.position.set(x, -10, 4)
    const mist = new T.Sprite(new T.SpriteMaterial({ opacity: 0.72 }))
    island.add(water, mist)
    sight.waterfall(water, mist)
    return { water, mist }
  }
  const near = create(0),
    far = create(-20)
  const aim = new T.Vector3(0, 1, 0)
  sight.resolve(stage, camera, aim, false)
  assert.ok(near.water.material.opacity < 0.1 && near.mist.material.opacity < 0.1)
  assert.equal(far.water.material.opacity, 0.87)
  island.position.x = 3.8
  sight.resolve(stage, camera, aim, false)
  assert.ok(near.water.material.opacity > 0.1 && near.water.material.opacity < 0.87)
  island.position.x = 20
  sight.resolve(stage, camera, aim, false)
  assert.equal(near.water.material.opacity, 0.87)
  assert.ok(far.water.material.opacity < 0.1)
  sight.resolve(stage, camera, aim, true)
  assert.equal(far.water.material.opacity, 0.87)
  assert.equal(far.mist.material.opacity, 0.72)
  sight.release(far.water)
  sight.resolve(stage, camera, aim, false)
  assert.equal(far.water.material.opacity, 0.87)
})
