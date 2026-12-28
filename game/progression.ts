import { type Core, log } from '../engine/core'
import { adjacent } from '../worlds/topology'
import { relic } from '../worlds/hollows'
import { getRoute, ENDLESS } from '../worlds/routes'
import { observatories } from '../worlds/observatories'
import { sectors } from '../worlds/climate'
import { type Progress, level, newGame, population } from './state'
import { unlockedWorlds, skills } from './economy/upgrades'
import { compute } from './automation/network'
import { startMode, orbitCost } from './modes'

export const entryCosts = [
  { type: 0, cost: 0, units: 0, runs: 0 },
  { type: 0, cost: 240, units: 1, runs: 3 },
  { type: 2, cost: 580, units: 3, runs: 4 },
  { type: 1, cost: 3200, units: 6, runs: 4 },
  { type: 3, cost: 28000, units: 15, runs: 4 },
  { type: 2, cost: 580000, units: 40, runs: 5 },
  { type: 1, cost: 4500000, units: 120, runs: 5 },
  { type: 3, cost: 67000000, units: 300, runs: 6 },
]
export const routesIn = (s: Progress, sector: number) =>
  Object.keys(s.lines).filter((k) => Math.floor(+k / 10) === sector).length
export const activeLines = (s: Progress) =>
  Object.values(s.lines).filter((l) => l.active && l.fleet.some((n) => n > 0)).length
export const bestCount = (s: Progress) =>
  Object.entries(s.lines).filter(([id, l]) => l.best.seconds <= getRoute(+id).par).length

export function openRoute(s: Progress, id: number) {
  if (!s.opened.includes(id)) s.opened.push(id)
}
export function reveal(s: Progress) {
  const id = s.route
  if (s.mode === 'Daily Network' || s.mode === 'Custom') return
  if (id >= ENDLESS) {
    checkOrbit(s)
    return
  }
  const sector = Math.floor(id / 10)
  for (const next of adjacent(id, 1)) if (next < 10 * (sector + 1)) openRoute(s, next)
  if (level(s, 'survey')) for (const next of adjacent(id, 2)) if (next < 10 * (sector + 1)) openRoute(s, next)
  if (id === 79) {
    s.done = true
    openRoute(s, ENDLESS)
  }
}
export function checkOrbit(s: Progress) {
  const id = s.route
  if (id < ENDLESS || id >= 1e6 || !s.lines[id] || Math.max(...s.rates) < orbitCost(id)) return
  if (id + 1 < 1e6) openRoute(s, id + 1)
}
export function gate(s: Progress, sector: number) {
  const def = entryCosts[sector]
  const complete = routesIn(s, sector - 1)
  const need = Math.max(1, def.runs - level(s, 'express'))
  const crews = s.mode === 'Minimalist' ? 0 : def.units
  const funds = log(def.cost * 0.79 ** level(s, 'permit'))
  const valid =
    complete >= need &&
    population(s) >= crews &&
    s.earned[def.type] + 1e-9 >= funds &&
    s.mode !== 'Daily Network' &&
    s.mode !== 'Custom'
  return { complete, need, crews, type: def.type, funds, valid }
}
export function openSector(s: Progress, sector: number) {
  if (
    !Number.isSafeInteger(sector) ||
    sector < 1 ||
    sector > 7 ||
    s.opened.includes(sector * 10) ||
    !s.opened.includes((sector - 1) * 10)
  )
    return false
  const info = gate(s, sector)
  if (!info.valid) return false
  // A tower responds to lifetime throughput. Unlocking it never spends the bank.
  openRoute(s, sector * 10)
  return true
}
export function ascension(c: Core, s: Progress) {
  if (s.mode !== 'Campaign' && s.mode !== 'Endless') return 0
  const cores = c.cores(s.peak, unlockedWorlds(s), bestCount(s), s.history.length)
  return cores ? cores + level(s, 'prism') + relic(s, 15) : 0
}
export function ascend(c: Core, s: Progress) {
  const reward = ascension(c, s)
  if (!reward) return false
  const fresh = startMode(s.mode)
  fresh.history = [...s.history, { time: Date.now(), cores: reward, routes: Object.keys(s.lines).length }]
  fresh.balances[4] = c.add(s.balances[4], log(reward))
  fresh.earned[4] = c.add(s.earned[4], log(reward))
  fresh.observatories = s.observatories.slice()
  fresh.discoveries = s.discoveries.slice()
  fresh.orbits = s.orbits
  fresh.variant = (s.variant + 1) % 3
  fresh.medals = [...s.medals]
  for (const k of skills) if (k.branch === 'Prestige' && level(s, k.id)) fresh.skills[k.id] = level(s, k.id)
  grants(fresh)
  if (s.mode === 'Campaign' && level(s, 'archive') && s.lines[0]) {
    const retained = structuredClone(s.lines[0])
    retained.fleet.fill(0)
    retained.fleet[0] = Math.min(10, 2 * level(s, 'archive'))
    retained.orders = []
    retained.to = -1
    retained.share = 0
    fresh.lines[0] = retained
    fresh.skills.memory = 1
    reveal(fresh)
  }
  Object.assign(s, fresh)
  s.rates = compute(c, s).rates
  return true
}
export function grants(s: Progress) {
  if (s.observatories.includes(7)) {
    s.skills.hook = 1
    s.skills.glide = 1
    s.skills.flight = 1
  }
  if (s.orbits) {
    s.skills.dash = 1
    s.skills.memory = 1
    s.skills.survey = 1
  }
  if (level(s, 'boots') || s.orbits) {
    s.skills.double = 1
    s.skills.sprint = 1
  }
  if (level(s, 'headstart') || s.orbits) {
    const starter = level(s, 'headstart') ? 180 * 5 ** (level(s, 'headstart') - 1) : 0
    s.balances[0] = log((s.mode === 'Endless' ? 35000 : 0) + starter + s.orbits * 3200)
  }
}
export function rekindle(s: Progress) {
  if (s.mode !== 'Campaign' || !s.done || s.history.length < 3 * (1 + s.orbits)) return false
  const fresh = newGame()
  fresh.observatories = s.observatories.slice()
  fresh.discoveries = s.discoveries.slice()
  fresh.orbits = s.orbits + 1
  fresh.variant = (s.variant + 2) % 3
  fresh.history = s.history.slice()
  fresh.medals = s.medals.slice()
  for (const k of skills) if (k.branch === 'Prestige' && level(s, k.id)) fresh.skills[k.id] = level(s, k.id)
  fresh.earned[4] = s.earned[4]
  fresh.balances[4] = s.balances[4]
  grants(fresh)
  Object.assign(s, fresh)
  return true
}
export const achievementNames = [
  'First light',
  'Second wind',
  'Out of office',
  'Fast lane',
  'Postmaster',
  'Long way home',
  'The next dawn',
  'Grid engineer',
  'Private signal',
  'Day trip',
  'All aboard',
  'The long now',
  'Upstream',
  'Change of plan',
  'Departure board',
  'One more try',
]
export function achievements(s: Progress) {
  const stats = [
    !!s.lines[0],
    !!level(s, 'double'),
    population(s) > 0,
    !!s.lines[0]?.best.shortcut,
    population(s) >= 1000,
    !!s.lines[79],
    !!s.history.length,
    Object.values(s.works).some((w) => w.length >= 3),
    s.secrets.length > 0,
    s.mode === 'Daily Network' && s.done,
    activeLines(s) >= 8,
    Object.keys(s.lines).some((k) => +k >= ENDLESS && +k < 1e6),
    Object.values(s.lines).some((l) => l.orders.length > 0),
    Object.values(s.lines).some((l) => l.to >= 0),
    Object.keys(s.lines).length >= 50,
    s.falls >= 10,
  ]
  const out = achievementNames.map((name, i) => ({
    key: 'first' + i,
    name,
    done: stats[i],
    note: [
      'Activate Sunrise Steps',
      'Equip Double jump',
      'Deploy a courier',
      'Use the high pad',
      'Operate 1,000 couriers',
      'Deliver the final package',
      'Ascend a world',
      'Build three structures on one route',
      'Find a hidden cache',
      'Finish a daily dispatch',
      'Run eight lines together',
      'Clear an endless route',
      'Edit a route command',
      'Link two production lines',
      'Record 50 routes',
      'Recover from 10 falls',
    ][i],
  }))
  sectors.forEach((sector, i) => {
    out.push({
      key: 'tower' + i,
      name: observatories[i][0],
      done: s.observatories.includes(i),
      note: 'Climb to the observatory in ' + sector.name,
    })
    out.push({
      key: 'sec' + i,
      name: sector.name,
      done: routesIn(s, i) === 10,
      note: 'Activate all ten relays in this sector',
    })
    for (let j = 0; j < 10; j++) {
      const id = i * 10 + j
      out.push({
        key: 'par' + id,
        name: getRoute(id).name,
        done: !!s.lines[id] && s.lines[id].best.seconds <= getRoute(id).par,
        note: 'Finish in ' + getRoute(id).par.toFixed(1) + ' s or less',
      })
    }
  })
  for (let i = 1; i <= 12; i++)
    out.push({
      key: 'scale' + i,
      name: 'Output × 10⁺' + i,
      done: s.rates[0] + 1e-9 >= i,
      note: 'Produce 10^' + i + ' Energy each second',
    })
  return out
}
export function medals(s: Progress) {
  if (s.mode === 'Sandbox') return []
  const unlocked = achievements(s).filter((a) => a.done && !s.medals.includes(a.key))
  s.medals.push(...unlocked.map((a) => a.key))
  return unlocked
}
