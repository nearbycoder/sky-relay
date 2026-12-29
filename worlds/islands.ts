import { random, type Vec } from '../engine/core'
import type { Route } from './routes'
import { base } from './topology'

export interface Island {
  at: Vec
  radius: number
  depth: number
  height: number
  trees: number
  near: boolean
  index: number
}

// The station's exposed turf disc sits just below the metal deck.
export const apron = { radius: 11.49 / 2, depth: 10.48 / 2, y: -0.455, height: 0.99 }

// Ground is world data. Every quality setting and the headless simulation
// use the same turf outlines, even though flowers and rock detail can vary.
export function islandPlan(route: Route, coords: Vec[], shift: Vec, variant: number) {
  const { id, sector } = route,
    seed = id + variant * 61,
    rng = random(1187 + seed)
  const north = Math.min(...coords.map((p) => p[2])),
    south = Math.max(...coords.map((p) => p[2])),
    middle = (north + south) / 2
  const avoid = (x: number, z: number, d: number) =>
    coords.some((p) => Math.hypot(x - p[0], z - p[2]) < d + 9.2)
  const [ex, ey, far] = route.blocks[route.finish].at
  const waterline = sector < 4 ? -3.14 - (id < 80 ? base(id) : 0) : undefined
  const islands: Island[] = []
  const add = (at: Vec, radius: number, height: number, trees: number, depth = radius, index = -1) => {
    const island = { at, radius, depth, height, trees, near: depth !== radius, index }
    // The submerged foundation behind the first fork is below the lake bed.
    if (waterline === undefined || at[1] > waterline) islands.push(island)
    return island
  }
  // Leave the launch edge flush with the deck so the opening gap stays open.
  const start = add([0, -0.26, 1.14], 9.41, 24, 13, 6.14)
  const finish = add([ex, ey - 0.46, far], 7.5, 26, 7, 5)
  const outposts =
    id === 0
      ? [
          add([-21.8, -1.6, -18.1], 8.6, 29, 7),
          add([22.5, -1.9, -25], 10.7, 24, 6),
          add([10.6, -6.4, far - 26.3], 13.4, 32, 13),
        ]
      : []
  const distant: Island[] = []
  for (let i = 0; i < 21; i++) {
    const a = (2 * Math.PI * i) / 21 + 0.16,
      d = 39 + rng() * 54
    const x = Math.cos(a) * d,
      z = middle + Math.sin(a) * d
    if (Math.abs(x) < 16 && z < 4) continue
    const y = -2.9 + rng() * 14.3
    const radius = 4.2 + 9 * rng()
    if (avoid(x, z, radius)) continue
    distant.push(add([x, y, z], radius, 34, sector >= 3 ? 0 : Math.floor(8 * rng()), radius, i))
  }
  return {
    id,
    sector,
    seed,
    variant,
    origin: [...shift] as Vec,
    waterline,
    middle,
    far,
    avoid,
    islands,
    start,
    finish,
    outposts,
    distant,
  }
}
export type IslandPlan = ReturnType<typeof islandPlan>
