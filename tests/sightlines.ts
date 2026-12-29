import * as T from 'three'
import { suit } from './pilot'
import type { Session } from '../game/session'
import type { Viewport } from '../engine/rendering/renderer'

// Keep the probe in the same module graph as the game. Loading a standalone
// Three.js distribution here would create a second set of scene classes.
export function checkWorkshops(g: Session, view: Viewport) {
  const problems = []
  const ray = new T.Raycaster()
  const target = new T.Vector3()
  const candidates: T.Mesh[] = []
  for (let id = 0; id < 80; id++) {
    g.state.opened = Array.from({ length: id + 1 }, (_, i) => i)
    g.state.skills = suit(id)
    if (!g.travel(id)) throw Error('Failed to enter route ' + id)
    const where = g.route.blocks.findIndex((b) => b.tag === 'hollow')
    g.p.set(g.route.blocks[where].at)
    g.p[6] = where + 1
    g.p[19] = g.p[1]
    g.events = []
    g.state.discoveries = [id]
    g.pendingAwards = []
    view.load(g)
    for (let j = 0; j < 8; j++) {
      view.resetCamera()
      view.yaw = (Math.PI * j) / 4
      view.frame(g, 0.02)
      const cam = view.camera
      target.fromArray(g.position)
      target.y += 1.13
      target.sub(cam.position)
      ray.near = cam.near
      ray.far = target.length() - 0.62
      ray.set(cam.position, target.normalize())
      candidates.length = 0
      view.stage.traverseVisible((object) => {
        if (!(object instanceof T.Mesh)) return
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        if (materials.some((m) => !m.transparent || (object.name === 'Waterfall' && m.opacity > 0.1)))
          candidates.push(object)
      })
      if (!candidates.length) throw Error('No scenery to test')
      const hit = ray.intersectObjects(candidates, false)[0]
      if (hit) problems.push([g.route.name, j * 45, hit.object.name, hit.instanceId])
    }
  }
  return problems
}

// Query the actual rendered triangles independently of the physics buffer.
export function turfHeight(view: Viewport, x: number, z: number) {
  const mesh = view.stage.getObjectByName('Islands')
  if (!mesh) throw Error('Missing island geometry')
  mesh.updateWorldMatrix(true, false)
  const ray = new T.Raycaster(new T.Vector3(x, 100, z), new T.Vector3(0, -1, 0))
  const top = ray.intersectObject(mesh, false).find((hit) => (hit.face?.normal.y ?? 0) > 0.999)
  if (!top) throw Error('No turf under the pilot')
  return top.point.y
}
