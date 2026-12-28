import { Core, type Vec } from '../engine/core'
import type { Route, Platform } from './routes'

export const observatories = [
  ['Wind organ', 'Slipstream', 'Add a dash before landing once Air dash is equipped.', 'wind'],
  ['Copper loft', 'Blueprint press', 'Build two extra structures on every path.', 'construction'],
  ['Crown of leaves', 'Vine swing', 'Grappling restores a spent air jump.', 'cable'],
  ['Ember chamber', 'Conductor', 'All active routes can synchronize, even over par.', 'radio-tower'],
  ['Rain catcher', 'Cloud battery', 'Collecting a diamond restores one dash.', 'gem'],
  ['Inverted well', 'Magnetic wings', 'Reversing gravity refills the flight tank.', 'globe-2'],
  ['Bell tower', 'Minute hand', 'Cut the return time of all courier capsules in half.', 'timer'],
  [
    'Last telescope',
    'Pilot light',
    'Keep Glide, Grappling hook and Powered flight on every new journey after Ascension.',
    'sparkles',
  ],
] as const

export function addObservatory(r: Route, origin: Vec, side: number, direction: number) {
  if (r.id >= 80 || r.id % 10 !== 9) return
  const p = Core.active.observatory(r.sector),
    roof = p.length - 5
  const position = (k: number): Vec => [
    origin[0] + side * p[k],
    origin[1] + p[k + 1],
    origin[2] + direction * p[k + 2],
  ]
  for (let k = 0; k < p.length; k += 5) {
    const at = position(k),
      w = p[k + 3],
      kind = p[k + 4]
    const b: Platform = { at, size: [w, w], kind: 'deck', tag: k === roof ? 'observatory' : 'ascent' }
    if (kind === 1) {
      b.kind = 'lift'
      b.drift = [0, 0.89, 0]
      b.period = 3.36
    }
    if (kind === 2) {
      const next = position(k + 5)
      const dx = next[0] - at[0],
        dz = next[2] - at[2],
        len = Math.hypot(dx, dz)
      b.kind = 'belt'
      b.force = [(dx * 2.6) / len, (dz * 2.6) / len]
    }
    if (kind === 3) b.hazard = true
    if (kind === 4) {
      b.kind = 'lift'
      b.drift = [1.47, 0, 0.64]
      b.period = 4.08
    }
    if (kind === 5) b.kind = 'field'
    if (kind === 6) b.kind = 'phase'
    if (r.sector >= 2 && k % 15 === 5) r.anchors.push([at[0], at[1] + 5.85, at[2]])
    r.blocks.push(b)
  }
  // A roof-mounted launch pad points back toward the switch on the main route.
  const [x, y, z] = position(roof)
  const exit: Vec = [x - side * 4.53, y - 0.04, z]
  const target = r.blocks.findIndex((b) => b.kind === 'plate')
  const to = r.blocks[target].at
  const dt = (10.8 + Math.sqrt(10.8 ** 2 + 48 * (exit[1] - to[1]))) / 24
  r.blocks.push({
    at: exit,
    kind: 'boost',
    tag: 'return',
    target,
    size: [2.64, 3.14],
    force: [(to[0] - exit[0]) / dt, (to[2] - exit[2]) / dt],
  })
}
