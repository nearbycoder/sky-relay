import { format, fmtTime, log, random } from '../engine/core'
import { CUSTOM, DAILY, ENDLESS, getRoute, specialId } from '../worlds/routes'
import { newGame, population, type Progress, type Mode, type Challenge } from './state'
export function orbitCost(id: number) {
  return log(1500) + (id - ENDLESS) * log(1.85)
}

export const modes: { name: Mode; icon: string; desc: string }[] = [
  {
    name: 'Campaign',
    icon: 'flag',
    desc: 'Reconnect eight districts, train couriers and bring the last package home.',
  },
  {
    name: 'Sandbox',
    icon: 'infinite',
    desc: 'Every route, unlimited supplies and all movement abilities. Experiment freely.',
  },
  {
    name: 'Optimization',
    icon: 'timer',
    desc: 'Earn the most Energy in five minutes, including all your deliveries.',
  },
  {
    name: 'Speedrun',
    icon: 'fast-forward',
    desc: 'A clean start. Reach Homeward as fast as possible with a running clock.',
  },
  {
    name: 'Minimalist',
    icon: 'layers',
    desc: 'Log three routes and sustain 18 Energy/s with the fewest bots and builds.',
  },
  {
    name: 'Daily Network',
    icon: 'calendar-days',
    desc: 'One new route, fleet limit and output goal every day at midnight UTC.',
  },
  {
    name: 'Endless',
    icon: 'orbit',
    desc: 'Start with a veteran’s kit. Cross new skyways and meet a growing output quota.',
  },
  {
    name: 'Custom',
    icon: 'settings-2',
    desc: 'Set the seed, supplies, crew limit and objective. Send a link to a friend.',
  },
]
export const competitive = (s: Progress) => !['Campaign', 'Sandbox', 'Endless'].includes(s.mode)
export const clocked = (s: Progress) => competitive(s) && !!s.startedAt && !s.done
export const eligibleOffline = (s: Progress) => s.mode === 'Campaign' || s.mode === 'Endless'
export const kinds = ['Sprint', 'Factory', 'Frugal'] as const
export function parseChallenge(code: string): Challenge | null {
  if (!/^[0-9]{1,9}(-[0-9]{1,9}){4}$/.test(code)) return null
  const [seed, k, target, budget, limit] = code.split('-').map(Number)
  if (
    seed < 1 ||
    seed > 9999999 ||
    !kinds[k] ||
    target < 1 ||
    target > 1e8 ||
    budget < 0 ||
    budget > 1e8 ||
    limit < 1 ||
    limit > 5000
  )
    return null
  return { seed, kind: kinds[k], target, budget, limit }
}
export const challengeCode = (c: Challenge) =>
  [c.seed, kinds.indexOf(c.kind), c.target, c.budget, c.limit].join('-')
export function startMode(mode: Mode, config?: Challenge, now = Date.now()) {
  const s = newGame(mode)
  s.day = new Date(now).toISOString().slice(0, 10)
  s.created = s.saved = now
  if (mode === 'Sandbox') {
    s.opened = Array.from({ length: 80 }, (_, i) => i)
    return s
  }
  if (mode === 'Daily Network' || mode === 'Custom' || mode === 'Endless') {
    s.skills = {
      double: 1,
      sprint: 1,
      dash: 1,
      hook: 1,
      triple: 1,
      air: 2,
      memory: 1,
      wall: 1,
      runwall: 1,
      ledge: 1,
      launch: 1,
      blink: 1,
      glide: 1,
      rail: 1,
      stride: 2,
    }
    if (mode === 'Endless') {
      s.route = ENDLESS
      s.opened = [ENDLESS]
      s.skills.flight = 1
      s.balances = [log(35000), log(13000), log(17000), log(4000), log(0)]
    } else {
      if (mode === 'Daily Network') {
        const id = specialId(s.day),
          rng = random(id * 5191),
          r = getRoute(id)
        s.seed = id - DAILY
        const limit = 3 + Math.floor(rng() * 6)
        const target = Math.max(1, Math.floor(((r.pay * 0.34) / (r.par + 1.3)) * limit * 0.83))
        s.challenge = { kind: 'Factory', target, seed: s.seed, limit, budget: Math.round(19 * limit * 1.55) }
        s.route = id
      } else {
        if (config && parseChallenge(challengeCode(config))) s.challenge = { ...config }
        s.seed = s.challenge.seed
        s.route = CUSTOM + s.seed
      }
      s.opened = [s.route]
      s.balances[0] = log(s.challenge.budget)
    }
  }
  return s
}
export function componentsUsed(s: Progress) {
  return population(s) + Object.values(s.works).reduce((n, k) => n + k.length, 0)
}
export function challengeProgress(s: Progress, now = Date.now()) {
  if (!s.startedAt) return 0
  const elapsed = Math.max(0, (now - s.startedAt) / 1000)
  return s.mode === 'Optimization' ? Math.min(300, elapsed) : elapsed
}
export function modeHint(s: Progress, now = Date.now()) {
  const t = challengeProgress(s, now),
    c = s.challenge
  if (s.mode === 'Campaign' && s.route < ENDLESS) return ''
  if (s.mode === 'Sandbox') return 'Sandbox · Unlimited resources'
  if ((s.mode === 'Endless' || s.mode === 'Campaign') && s.route >= ENDLESS && s.route < DAILY)
    return 'Next orbit · Clear and earn ' + format(orbitCost(s.route)) + '/s'
  if (s.done) return 'Challenge finished · ' + scoreText(s.mode, s.score)
  if (s.mode === 'Optimization') return fmtTime(300 - t) + ' left · ' + format(s.earned[0]) + ' earned'
  if (s.mode === 'Speedrun') return fmtTime(t) + ' · Finish Homeward'
  if (s.mode === 'Minimalist')
    return Object.keys(s.lines).length + '/3 routes · 18 Energy/s · ' + componentsUsed(s) + ' parts'
  return (
    fmtTime(t) +
    ' · ' +
    (c.kind === 'Sprint'
      ? 'Beat ' + c.target + ' s'
      : c.kind === 'Frugal'
        ? 'Clear with ≤ ' + c.target + ' parts'
        : 'Reach ' + format(log(c.target)) + '/s') +
    ' · ' +
    population(s) +
    '/' +
    c.limit +
    ' bots'
  )
}
export function scoreText(mode: Mode, score: number) {
  if (mode === 'Optimization') return format(score) + ' Energy'
  if (mode === 'Minimalist') return score + ' parts'
  return fmtTime(score)
}
export function finishMode(s: Progress, now = Date.now()) {
  if (!competitive(s) || s.score !== 0 || !s.startedAt) return false
  const t = challengeProgress(s, now)
  let score = 0
  if (s.mode === 'Optimization' && t >= 300) score = s.earned[0]
  if (s.mode === 'Minimalist' && Object.keys(s.lines).length >= 3 && s.rates[0] >= log(18))
    score = componentsUsed(s)
  if (s.mode === 'Speedrun' && s.lines[79]) score = t
  if ((s.mode === 'Daily Network' || s.mode === 'Custom') && s.lines[s.route]) {
    const c = s.challenge
    if (c.kind === 'Factory' && Math.max(...s.rates) >= log(c.target)) score = t
    if (c.kind === 'Frugal' && componentsUsed(s) <= c.target) score = t
    if (c.kind === 'Sprint' && s.lines[s.route].best.seconds <= c.target)
      score = s.lines[s.route].best.seconds
  }
  if (score === 0) return false
  s.done = true
  s.score = score
  return true
}
