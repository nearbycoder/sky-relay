import * as T from 'three'
import { clamp, type Core } from '../core'
import type { Line } from '../../game/state'

export interface Selection {
  id: number
  type: number
  index: number
  solo: boolean
}

export interface Itinerary {
  type: number
  pace: number
  recall: number
  cycle: number
  plan: { path: number[]; seconds: number }
}

export const densityFor = (line: Line) => clamp((line.fleet.reduce((a, b) => a + b, 0) - 12) / 165, 0, 1)

// Both the regular instance buffers and the inspection camera use the same
// clock, lane spacing, trajectory and return arc. Never integrate per bot.
export function courierPose(
  core: Core,
  route: Itinerary,
  index: number,
  total: number,
  density: number,
  now: number,
  obj: T.Object3D,
) {
  const { type, pace, cycle, recall, plan } = route
  const phase = (now + type * 0.6 + (index / total) * cycle) % cycle
  const angle = index * 2.39996 + type * 0.6
  const lateral = 1.06 + 0.17 * (index % 4) + density * (0.7 + (index % 5) * 0.51)
  const dx = Math.cos(angle) * lateral,
    dz = Math.sin(angle) * lateral
  const fly =
    1.04 +
    0.18 * Math.sin(4.2 * now + index) +
    (total > 5 ? (index % 4) * 0.39 : 0) +
    density * (type * 0.66 + (index % 3) * 0.34)
  const pt = core.sample(plan.path, Math.min(plan.seconds, phase * pace))
  obj.position.set(pt[0] + dx, pt[1] + fly, pt[2] + dz)
  let yaw = Math.atan2(pt[3], pt[5]),
    size = 0.8 - 0.24 * density
  if (phase > cycle - recall) {
    const f = (phase - cycle + recall) / recall
    const lift = Math.sin(f * Math.PI)
    const eased = f * f * (3 - 2 * f)
    // Land at the exact first recorded pose, including a running start.
    obj.position.x +=
      (plan.path[1] + dx - obj.position.x) * eased + lift * density * (type % 2 ? 1 : -1) * (4 + type * 0.66)
    obj.position.y += (plan.path[2] + fly - obj.position.y) * eased + (5.1 + density * type * 0.52) * lift
    obj.position.z += (plan.path[3] + dz - obj.position.z) * eased
    yaw = 0
    size *= 1 - 0.34 * lift
  }
  obj.rotation.set(0.11 + 0.074 * Math.cos(now * 5 + index), yaw, 0.126 * Math.sin(index + 3.3 * now))
  obj.scale.setScalar(size)
  obj.updateMatrix()
  return phase
}
