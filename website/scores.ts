import { github } from './shared'
import type { Mode, Progress } from '../game/state'
import { fmtTime, format } from '../engine/core'

export type Score = { mode: Mode; day: string; value: number; pilot: string; url?: string }
export const competitions: Mode[] = ['Daily Network', 'Speedrun', 'Optimization', 'Minimalist']
export function recordLink(s: Progress) {
  if (!s.done || !competitions.includes(s.mode)) return ''
  const data = JSON.stringify({ mode: s.mode, day: s.day, value: s.score })
  return (
    github +
    '/issues/new?' +
    new URLSearchParams({
      title: 'Relay record · ' + s.mode + ' · ' + s.day,
      body: 'Sky Relay score v1\n' + data + '\n\nShare a screenshot of your results here if you like.',
    }).toString()
  )
}
export const scoreLabel = (m: Mode, n: number) =>
  m === 'Optimization' ? format(n) + ' Energy' : m === 'Minimalist' ? n + ' parts' : fmtTime(n)
export function localScores(): Score[] {
  try {
    return JSON.parse(localStorage.getItem('sky-relay.records') || '[]')
      .filter(
        (s: Score) => competitions.includes(s.mode) && Number.isFinite(s.value) && typeof s.day === 'string',
      )
      .slice(0, 100)
  } catch {
    return []
  }
}
export function remember(s: Progress) {
  if (!s.done || !competitions.includes(s.mode)) return
  const local = localScores()
  const next: Score = { mode: s.mode, day: s.day, value: s.score, pilot: 'You' }
  try {
    localStorage.setItem('sky-relay.records', JSON.stringify([next, ...local].slice(0, 100)))
  } catch {}
}
export function sorted(data: Score[], mode: Mode) {
  const rows = data.filter((r) => r.mode === mode)
  return rows.sort((a, b) => (mode === 'Optimization' ? b.value - a.value : a.value - b.value))
}
export async function communityScores(): Promise<Score[]> {
  const r = await fetch('https://api.github.com/repos/nearbycoder/sky-relay/issues?per_page=100&state=all', {
    signal: AbortSignal.timeout(7000),
  })
  if (!r.ok) throw Error('Community board unavailable')
  const list = await r.json()
  const rows: Score[] = []
  for (const issue of list) {
    if (issue.pull_request || !issue.title.startsWith('Relay record · ') || !issue.body) continue
    try {
      const [header, payload] = issue.body.replaceAll('\r', '').split('\n')
      if (header !== 'Sky Relay score v1') continue
      const { mode, value, day } = JSON.parse(payload)
      if (
        !competitions.includes(mode) ||
        !Number.isFinite(value) ||
        typeof day !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
        value <= 0 ||
        value > 1e9 ||
        !Number.isSafeInteger(issue.number)
      )
        continue
      rows.push({
        mode,
        value,
        day,
        pilot: String(issue.user.login),
        url: github + '/issues/' + issue.number,
      })
    } catch {}
  }
  return rows
}
