import { type Core, log, ZERO } from '../../engine/core'
import { getRoute, CUSTOM, DAILY, ENDLESS, specialId } from '../../worlds/routes'
import { type Progress, type Recording, type Line, newGame, line, population } from '../state'
import { skills } from '../economy/upgrades'
import { components, siteFor, allowedSite, buildLimit } from '../infrastructure'
import { modes, challengeCode, parseChallenge } from '../modes'
import { orderAt, branch } from '../automation/editor'
import { compute, capacity } from '../automation/network'

export const FORMAT = 'sky-relay/progress'
export const MAX_FILE = 96 * 1024 * 1024
export function encode(c: Core, s: Progress) {
  const body = JSON.stringify(s)
  return JSON.stringify({ format: FORMAT, version: 2, checksum: c.checksum(body), data: s })
}
function valid(ok: unknown, field: string): asserts ok {
  if (!ok) throw Error('Invalid ' + field + ' in this save.')
}
function numeric(n: unknown, lo = 0, hi = 1e15) {
  return typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi
}
function integer(n: unknown, lo = 0, hi = 1e12) {
  return numeric(n, lo, hi) && Number.isSafeInteger(n)
}
function object(o: unknown) {
  return o && typeof o === 'object' && !Array.isArray(o)
}
function wallet(a: unknown) {
  valid(Array.isArray(a) && a.length === 5 && a.every((x) => numeric(x, ZERO, 1e7)), 'resource totals')
  return a.slice() as number[]
}
function readRoute(i: number) {
  valid(integer(i, 0, 2e9) && (i < 80 || i >= ENDLESS), 'route')
  return getRoute(i)
}
function validateTrace(c: Core, id: number, v: Recording) {
  const r = readRoute(id)
  valid(
    object(v) &&
      Array.isArray(v.path) &&
      v.path.length <= 24000 &&
      v.path.every(Number.isFinite) &&
      numeric(v.seconds, 0.3, 300) &&
      integer(v.flags, 0, 1023) &&
      integer(v.charges, 0, r.pickups.length) &&
      typeof v.shortcut === 'boolean',
    'recording',
  )
  valid(!c.validate(v.path, r.blocks[r.finish].at, v.seconds), 'courier motion')
  return { seconds: v.seconds, flags: v.flags, path: v.path, charges: v.charges, shortcut: v.shortcut }
}
function validateLine(c: Core, id: number, l: Line) {
  valid(
    object(l) &&
      integer(l.runs, 1) &&
      Array.isArray(l.fleet) &&
      l.fleet.length === 8 &&
      l.fleet.every((x) => integer(x, 0, 1e6)),
    'couriers',
  )
  const restored = line(validateTrace(c, id, l.best))
  if (l.previous) restored.previous = validateTrace(c, id, l.previous)
  valid(
    typeof l.active === 'boolean' &&
      integer(l.priority, -1, 3) &&
      Array.isArray(l.orders) &&
      l.orders.length <= 12,
    'route timetable',
  )
  restored.runs = l.runs
  restored.active = l.active
  restored.fleet = l.fleet
  restored.priority = l.priority
  for (const command of l.orders)
    valid(object(command) && orderAt(restored, command.at, command.command, command.value), 'waypoint')
  valid(restored.orders.length === l.orders.length, 'duplicate waypoint')
  return restored
}
// Version 1 stored linear wallet values and a single set of route recordings.
function migrate(data: Partial<Progress> & { energy?: number }) {
  const draft = newGame()
  const old = data.balances ?? [data.energy ?? 0, 0, 0, 0, 0]
  valid(Array.isArray(old) && old.length === 5 && old.every((x) => numeric(x, 0, 1e308)), 'legacy wallet')
  const restored: Progress = {
    ...draft,
    ...data,
    version: 2,
    balances: old.map(log),
    rates: draft.rates,
    earned: old.map(log),
    peak: log(old[0]),
  }
  for (const [id, l] of Object.entries(restored.lines)) restored.lines[id] = { ...line(l.best), ...l }
  return restored
}
export function decode(c: Core, raw: string): Progress {
  if (!raw || raw.length > MAX_FILE) throw Error('This file is empty or too large.')
  let envelope
  try {
    envelope = JSON.parse(raw)
  } catch {
    throw Error('This save is incomplete or unreadable.')
  }
  valid(object(envelope) && envelope.format === FORMAT && object(envelope.data), 'Sky Relay format')
  if (![1, 2].includes(envelope.version)) throw Error('This save needs a different Sky Relay version.')
  valid(
    envelope.version === envelope.data.version &&
      envelope.checksum === c.checksum(JSON.stringify(envelope.data)),
    'checksum',
  )
  const src: Progress = envelope.version === 1 ? migrate(envelope.data) : envelope.data
  valid(
    modes.some((m) => m.name === src.mode),
    'mode',
  )
  const s = newGame(src.mode)
  const bounded = ['seconds', 'created', 'saved', 'startedAt', 'score', 'peak'] as const
  for (const key of bounded) {
    valid(numeric(src[key], ['score', 'peak'].includes(key) ? ZERO : 0, 8e15), key)
    s[key] = src[key]
  }
  for (const key of ['shards', 'falls', 'bestCombo', 'orbits', 'seed', 'variant'] as const) {
    valid(integer(src[key], 0, key === 'variant' ? 2 : 1e12), key)
    s[key] = src[key]
  }
  valid(
    typeof src.done === 'boolean' &&
      typeof src.day === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(src.day) &&
      Number.isFinite(Date.parse(src.day)),
    'dispatch date',
  )
  s.day = src.day
  s.done = src.done
  valid(object(src.challenge), 'challenge')
  const cfg = parseChallenge(challengeCode(src.challenge))
  valid(cfg, 'custom objectives')
  s.challenge = cfg
  valid(Array.isArray(src.history) && src.history.length <= 100000, 'Ascension history')
  s.history = src.history.map((v) => {
    valid(object(v) && integer(v.time, 0, 8e15) && integer(v.cores) && integer(v.routes), 'Ascension')
    return { time: v.time, cores: v.cores, routes: v.routes }
  })
  valid(object(src.skills) && Object.keys(src.skills).length <= skills.length, 'skills')
  for (const [id, n] of Object.entries(src.skills)) {
    const k = skills.find((k) => k.id === id)
    valid(k && integer(n, 0, k.max), 'skill level')
    s.skills[id] = n
  }
  for (const key of ['opened', 'secrets', 'discoveries'] as const) {
    valid(Array.isArray(src[key]) && src[key].length <= 50000, 'map')
    const ids = Array.from(new Set(src[key]))
    for (const k of ids)
      valid(
        integer(k, 0, CUSTOM + 9999999) &&
          (k < 80 || k >= ENDLESS) &&
          (k < DAILY || k === src.route) &&
          (key !== 'discoveries' || k < 80),
        'station',
      )
    s[key] = ids
  }
  const towers = src.observatories ?? []
  valid(Array.isArray(towers) && towers.length <= 8 && towers.every((n) => integer(n, 0, 7)), 'observatories')
  s.observatories = Array.from(new Set(towers))
  valid(s.opened.includes(src.route), 'active station')
  readRoute(src.route)
  s.route = src.route
  if (s.mode === 'Custom') valid(s.route === CUSTOM + s.challenge.seed, 'custom seed')
  else if (s.mode === 'Daily Network') valid(s.route === specialId(s.day), 'daily seed')
  else valid(s.route < DAILY, 'district')
  valid(
    Array.isArray(src.medals) &&
      src.medals.length <= 1000 &&
      src.medals.every((id) => typeof id === 'string' && /^[a-z0-9]{1,24}$/.test(id)),
    'awards',
  )
  s.medals = Array.from(new Set(src.medals))
  s.balances = wallet(src.balances)
  s.earned = wallet(src.earned)
  s.rates = wallet(src.rates)
  valid(
    object(src.works) &&
      object(src.lines) &&
      Object.keys(src.lines).length <= 4096 &&
      Object.keys(src.works).length <= 4096,
    'network',
  )
  for (const [k, works] of Object.entries(src.works)) {
    valid(
      String(+k) === k && s.opened.includes(+k) && Array.isArray(works) && works.length <= buildLimit(s),
      'build sites',
    )
    const r = readRoute(+k)
    s.works[k] = []
    for (const b of works) {
      valid(
        object(b) &&
          components.some((x) => x.id === b.key) &&
          integer(b.rank, 1, 3) &&
          numeric(b.paid, -100, 100) &&
          allowedSite(s, +k, b.socket, b.key),
        'structure',
      )
      s.works[k].push({
        key: b.key,
        rank: b.rank,
        paid: b.paid,
        socket: b.socket,
        rotation: 0,
        at: siteFor(r, b.socket, b.key),
      })
    }
  }
  for (const [k, l] of Object.entries(src.lines)) {
    valid(String(+k) === k && s.opened.includes(+k), 'recorded station')
    s.lines[k] = validateLine(c, +k, l)
  }
  for (const [k, val] of Object.entries(src.lines))
    valid(branch(s, +k, val.to, val.share, val.threshold), 'network connection')
  valid(population(s) <= capacity(s), 'fleet capacity')
  const derived = compute(c, s).rates
  // Conditional transfers may have reached a target just before the last save.
  // Use the stored snapshot only when it agrees with the validated network.
  if (!s.rates.every((x, i) => Math.abs(x - derived[i]) < 1e-7)) s.rates = derived
  return s
}
