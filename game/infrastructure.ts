import { dist, log, type Core, type Vec } from '../engine/core'
import { block, getRoute, type Route } from '../worlds/routes'
import { rank, unlockedWorlds } from './economy/upgrades'
import { population, type Build, type Progress } from './state'
import { relic } from '../worlds/hollows'

export const components = [
  {
    id: 'bridge',
    name: 'Bridge',
    icon: 'construction',
    price: 90,
    res: 0,
    sector: 0,
    desc: 'Cover a gap with a safe deck. Higher grades extend the span.',
  },
  {
    id: 'lift',
    name: 'Freight lift',
    icon: 'chevrons-up',
    price: 80,
    res: 2,
    sector: 1,
    desc: 'A rising platform carries you to the next level. Each grade adds a metre of travel.',
  },
  {
    id: 'belt',
    name: 'Conveyor',
    icon: 'fast-forward',
    price: 110,
    res: 2,
    sector: 1,
    desc: 'An extra platform adds 3 m/s of travel per grade.',
  },
  {
    id: 'launch',
    name: 'Launch pad',
    icon: 'rocket',
    price: 145,
    res: 2,
    sector: 1,
    desc: 'Skip ahead by up to two, three or four stations.',
  },
  {
    id: 'anchor',
    name: 'Grapple anchor',
    icon: 'cable',
    price: 270,
    res: 2,
    sector: 2,
    desc: 'An overhead target for the grappling hook. Raise it with each grade.',
  },
  {
    id: 'pipe',
    name: 'Pipeline',
    icon: 'route',
    price: 120,
    res: 2,
    sector: 1,
    desc: 'Increase carrying capacity here by 18% per grade.',
  },
  {
    id: 'hangar',
    name: 'Deployment station',
    icon: 'bot',
    price: 180,
    res: 2,
    sector: 1,
    desc: 'Open 40 additional fleet slots per grade.',
  },
  {
    id: 'portal',
    name: 'Gate pair',
    icon: 'orbit',
    price: 9300,
    res: 2,
    sector: 4,
    desc: 'Walk into a gateway to cross up to three, four or five landings.',
  },
  {
    id: 'processor',
    name: 'Refinery',
    icon: 'factory',
    price: 560,
    res: 2,
    sector: 1,
    desc: 'Also produce 5% of this line’s output as Matter per grade.',
  },
  {
    id: 'storage',
    name: 'Storage silo',
    icon: 'boxes',
    price: 260,
    res: 2,
    sector: 1,
    desc: 'Add half an hour to the shared offline reserve per grade.',
  },
  {
    id: 'power',
    name: 'Energy node',
    icon: 'zap',
    price: 2700,
    res: 2,
    sector: 3,
    desc: 'Add 10% of base output as Energy per grade.',
  },
  {
    id: 'gravity',
    name: 'Gravity well',
    icon: 'globe-2',
    price: 56000,
    res: 2,
    sector: 5,
    desc: 'Soften gravity in a field with a 5, 7 or 9 metre radius.',
  },
]
export const grades = ['Mk I', 'Mk II', 'Mk III']
export const component = (id: string) => components.find((c) => c.id === id)
export const buildLimit = (s: Progress) =>
  s.mode === 'Sandbox' ? 32 : 4 + rank(s, 'permits') * 2 + (s.observatories.includes(1) ? 2 : 0)
export const rating = (s: Progress, id: number, key: string) =>
  (s.works[id] || []).reduce((a, b) => a + (b.key === key ? b.rank : 0), 0)
export const globalRating = (s: Progress, key: string) =>
  Object.keys(s.works).reduce((a, k) => a + rating(s, +k, key), 0)
function fixedCapacity(s: Progress) {
  if (s.mode === 'Sandbox') return 1e6
  if (s.mode === 'Daily Network' || s.mode === 'Custom') return s.challenge.limit
}
export function capacity(s: Progress) {
  return (
    fixedCapacity(s) ??
    12 +
      12 * relic(s, 3) +
      rank(s, 'hangar') * 24 +
      rank(s, 'warehouse') * 1000 +
      globalRating(s, 'hangar') * 40
  )
}
// A fleet that fits today must also fit when the save is validated tomorrow.
export function baysNeeded(s: Progress, removed: Build) {
  if (removed.key !== 'hangar' || fixedCapacity(s) !== undefined) return 0
  return Math.max(0, population(s) - capacity(s) + removed.rank * 40)
}
export function quote(s: Progress, key: string, grade = 1) {
  const item = component(key)!
  return log(item.price * 0.9 ** rank(s, 'stock') * 4 ** (grade - 1))
}
export function siteFor(r: Route, socket: number, key: string): Vec {
  const a = r.blocks[socket].at,
    b = r.blocks[socket + 1].at
  const item = components.findIndex((c) => c.id === key)
  if ([5, 6, 8, 9, 10].includes(item)) return [a[0] + (socket % 2 ? -3.7 : 3.7), a[1], a[2]]
  if (item === 7) return [a[0] + Math.min(1.68, r.blocks[socket].size[0] * 0.34), a[1], a[2] - 0.24]
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
}
export function allowedSite(s: Progress, id: number, socket: number, key: string, except = -1) {
  const r = getRoute(id)
  if (!Number.isInteger(socket) || socket < 0 || socket >= r.finish) return false
  const group = (k: string) =>
    ['bridge', 'belt', 'lift', 'launch'].includes(k)
      ? 1
      : ['pipe', 'hangar', 'power', 'processor', 'storage'].includes(k)
        ? 2
        : k
  return !(s.works[id] || []).some(
    (b, j) => j !== except && b.socket === socket && group(b.key) === group(key),
  )
}
export function construct(c: Core, s: Progress, key: string, socket: number) {
  const item = component(key),
    id = s.route,
    works = s.works[id] || []
  if (!item || works.length >= buildLimit(s) || !allowedSite(s, id, socket, key)) return false
  const cost = quote(s, key)
  if (s.mode !== 'Sandbox') {
    if (unlockedWorlds(s) <= item.sector || s.balances[item.res] + 1e-9 < cost) return false
    s.balances[item.res] = c.subtract(s.balances[item.res], cost)
  }
  const b: Build = { key, socket, rank: 1, at: siteFor(getRoute(id), socket, key), rotation: 0, paid: cost }
  works.push(b)
  s.works[id] = works
  return true
}
export function changeBuild(c: Core, s: Progress, index: number, act: string, socket: number) {
  const b = s.works[s.route]?.[index]
  if (!b) return false
  const item = component(b.key)!
  if (act === 'remove') {
    if (baysNeeded(s, b)) return false
    if (s.mode !== 'Sandbox') s.balances[item.res] = c.add(s.balances[item.res], b.paid + log(0.95))
    s.works[s.route].splice(index, 1)
  } else if (act === 'relocate') {
    if (!allowedSite(s, s.route, socket, b.key, index)) return false
    b.socket = socket
    b.at = siteFor(getRoute(s.route), socket, b.key)
  } else if (act === 'grade') {
    if (b.rank >= 3) return false
    const cost = quote(s, b.key, b.rank + 1)
    if (s.mode !== 'Sandbox') {
      if (s.balances[item.res] + 1e-9 < cost) return false
      s.balances[item.res] = c.subtract(s.balances[item.res], cost)
    }
    b.paid = c.add(b.paid, cost)
    b.rank++
  } else return false
  return true
}
export function routeFor(s: Progress, id = s.route): Route {
  const base = getRoute(id),
    works = s.works[id]
  if (!works?.length) return base
  const r: Route = { ...base, blocks: [...base.blocks], anchors: [...base.anchors] }
  for (const b of works) {
    const a = r.blocks[b.socket].at,
      n = r.blocks[b.socket + 1].at
    const [x, y, z] = b.at
    const total = dist(a, n)
    const dx = (n[0] - a[0]) / total,
      dz = (n[2] - a[2]) / total
    const span = 4.75 + b.rank * 1.6 + 1.25 * rank(s, 'extensions')
    const w = 2.64 + Math.abs(dx) * span,
      d = 2.64 + Math.abs(dz) * span
    const tag = 'made'
    if (b.key === 'bridge') r.blocks.push(block(x, y, z, w, d, 'build', { tag }))
    if (b.key === 'belt')
      r.blocks.push(block(x, y, z, w, d, 'belt', { tag, force: [dx * b.rank * 3, dz * b.rank * 3] }))
    if (b.key === 'lift')
      r.blocks.push(block(x, y, z, 3.1, 3.1, 'lift', { tag, drift: [0, b.rank + 0.41, 0], period: 3.4 }))
    if (b.key === 'launch') {
      const target = r.blocks[Math.min(r.finish, b.socket + 1 + b.rank)].at
      const flight = (10.8 + Math.sqrt(Math.max(3, 10.8 ** 2 - 48 * (target[1] - y)))) / 24
      const vx = (target[0] - x) / flight,
        vz = (target[2] - z) / flight,
        ratio = Math.min(1, 32 / Math.hypot(vx, vz))
      r.blocks.push(block(x, y + 0.22, z, 3.35, 3.35, 'boost', { tag, force: [vx * ratio, vz * ratio] }))
    }
    if (b.key === 'anchor') r.anchors.push([x, y + 4 + b.rank, z])
  }
  return r
}
export function blueprint(s: Progress) {
  return JSON.stringify(
    {
      format: 'sky-relay/blueprint',
      version: 1,
      items: (s.works[s.route] || []).map(({ key, rank, socket }) => ({ key, rank, socket })),
    },
    null,
    2,
  )
}
// Blueprints are applied atomically. A bad socket, an incompatible site or a
// short balance rolls the entire proposal back before it touches the live save.
export function install(c: Core, s: Progress, json: string) {
  if (json.length > 20000) return false
  try {
    const data = JSON.parse(json)
    if (
      data?.format !== 'sky-relay/blueprint' ||
      data.version !== 1 ||
      !Array.isArray(data.items) ||
      data.items.length > buildLimit(s) ||
      !data.items.length
    )
      return false
    const draft = structuredClone(s)
    for (const b of data.items) {
      if (!Number.isInteger(b.rank) || b.rank < 1 || b.rank > 3 || !construct(c, draft, b.key, b.socket))
        return false
      for (let i = 1; i < b.rank; i++)
        if (!changeBuild(c, draft, draft.works[s.route].length - 1, 'grade', b.socket)) return false
    }
    s.works = draft.works
    s.balances = draft.balances
    return true
  } catch {
    return false
  }
}
