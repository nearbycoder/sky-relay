import { Core } from '../engine/core'
import { books } from './itineraries'

// The campaign is one river of platforms. Each district spans six junctions.
// Its side paths split in open space and physically rejoin on the next island.
const elevations = [
  [0, 1.68, 3.06, 3.76, 2.06, 3.77, 2.63],
  [2.63, 4.6, 3.21, 6.35, 4.21, 6.76, 5],
  [5, 10, 15, 22, 28, 35, 43],
  [43, 35, 27, 19, 13, 8, 4],
  [4, 10, 14, 19, 14, 18, 26],
  [26, 30, 28, 33, 27, 34, 38],
  [38, 32, 26, 22, 17, 14, 9],
  [9, 17, 24, 33, 45, 57, 72],
]
export const junction = (id: number) =>
  id >= 1000 ? 48 + id - 1000 : Math.floor(id / 10) * 6 + Math.ceil((id % 10) / 2)
export const lane = (id: number) => (id >= 80 || id % 10 === 0 || id % 10 === 9 ? 0 : id % 2 ? -1 : 1)
export const paths = (j: number) => {
  if (j < 0) return []
  if (j >= 48) return [1000 + j - 48]
  const n = Math.floor(j / 6) * 10,
    k = j % 6
  return k === 0 ? [n] : k === 5 ? [n + 9] : [n + k * 2 - 1, n + k * 2]
}
export const adjacent = (id: number, amount: number) => paths(junction(id) + amount)
export const twin = (id: number) => (lane(id) ? id - lane(id) : -1)
export const base = (id: number) => (id >= 1000 ? 72 : elevations[Math.floor(id / 10)][junction(id) % 6])
const horizontal = (a: number[]) => {
  let length = 0,
    x = 0,
    z = 0
  for (let j = 0; j < a.length; j += 6) {
    length += Math.hypot(a[j] - x, a[j + 2] - z)
    x = a[j]
    z = a[j + 2]
  }
  return length
}
export function connect(id: number, data: number[], shape: number) {
  if (id === 0 || id >= 1e6) return data
  const side = lane(id),
    sector = Math.floor(id / 10),
    alt = twin(id)
  const length = horizontal(data)
  let depth = length * 0.964,
    rise = 0
  if (alt >= 0) {
    const [, bend, code] = books[sector][alt % 10]
    const partner = Core.active.layout(code + '$', sector, bend, alt * 23 + 12)
    depth = Math.min(length, horizontal(partner)) * 0.863
  }
  if (id < 1000) rise = elevations[sector][1 + (junction(id) % 6)] - base(id)
  return Core.active.connect(data, Math.round(depth * 1000) * 0.001, rise, side, shape, base(id))
}
