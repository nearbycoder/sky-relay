import { ZERO, log, type Vec } from '../engine/core'
export const resources = ['Energy', 'Flux', 'Matter', 'Resonance', 'Cores']
export const icons = ['zap', 'waves', 'box', 'orbit', 'sparkles']
export type Mode =
  'Campaign' | 'Sandbox' | 'Optimization' | 'Speedrun' | 'Minimalist' | 'Daily Network' | 'Endless' | 'Custom'
export interface Recording {
  seconds: number
  path: number[]
  flags: number
  charges: number
  shortcut: boolean
}
export interface Order {
  at: number
  command: 'Hold' | 'Boost' | 'Transfer' | 'Collect'
  value: number
}
export interface Line {
  best: Recording
  previous?: Recording
  runs: number
  fleet: number[]
  orders: Order[]
  priority: number
  active: boolean
  share: number
  to: number
  threshold: number
}
export interface Build {
  key: string
  at: Vec
  rotation: number
  rank: number
  socket: number
  paid: number
}
export type Challenge = {
  seed: number
  kind: 'Sprint' | 'Factory' | 'Frugal'
  target: number
  budget: number
  limit: number
}
export interface Progress {
  version: 2
  mode: Mode
  route: number
  opened: number[]
  balances: number[]
  rates: number[]
  peak: number
  skills: Record<string, number>
  lines: Record<string, Line>
  works: Record<string, Build[]>
  secrets: number[]
  discoveries: number[]
  observatories: number[]
  medals: string[]
  seconds: number
  earned: number[]
  created: number
  saved: number
  history: { time: number; cores: number; routes: number }[]
  variant: number
  orbits: number
  startedAt: number
  score: number
  challenge: Challenge
  shards: number
  falls: number
  bestCombo: number
  done: boolean
  day: string
  seed: number
}
export function newGame(mode: Mode = 'Campaign'): Progress {
  const now = Date.now()
  const initial = Array(5).fill(mode === 'Sandbox' ? log(1e100) : ZERO)
  return {
    version: 2,
    mode,
    route: 0,
    opened: [0],
    balances: initial,
    rates: Array(5).fill(ZERO),
    peak: ZERO,
    skills: {},
    lines: {},
    works: {},
    secrets: [],
    discoveries: [],
    observatories: [],
    medals: [],
    seconds: 0,
    earned: Array(5).fill(ZERO),
    created: now,
    saved: now,
    history: [],
    variant: 0,
    orbits: 0,
    startedAt: 0,
    score: 0,
    challenge: { seed: 486, kind: 'Sprint', target: 50, budget: 350, limit: 5 },
    shards: 0,
    falls: 0,
    bestCombo: 0,
    done: false,
    day: new Date(now).toISOString().slice(0, 10),
    seed: 0,
  }
}
export function level(s: Progress, id: string) {
  return s.skills[id] || 0
}
export function population(s: Progress) {
  let total = 0
  for (const l of Object.values(s.lines)) for (const n of l.fleet) total += n
  return total
}
export function line(record: Recording): Line {
  return {
    best: record,
    runs: 1,
    fleet: Array(8).fill(0),
    orders: [],
    priority: -1,
    active: true,
    share: 0,
    to: -1,
    threshold: 0,
  }
}
